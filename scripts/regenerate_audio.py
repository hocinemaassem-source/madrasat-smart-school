#!/usr/bin/env python3
"""
Batch Human-Like Arabic/English Audio Generator using Microsoft Edge Neural TTS (`edge-tts`).

Scans all curriculum JSON files in `src/data/subjects/*.json` (including `wordsIndex.json`),
maps every lesson, bilingual phrase, and vocabulary word to its EXACT existing relative MP3
filename (e.g. `audio/arabic/u1-l1.mp3`, `audio/words/ar/<hash>.mp3`, `audio/english/u1-l1-en.mp3`),
applies natural punctuation pause smoothing, synthesizes speech with `edge-tts`, and compresses
each file via `ffmpeg` to crystal-clear 64kbps mono MP3 with normalized loudness.

Environment Variables (or CLI flags):
  TEST_MODE=true|false        Default: true (only generates first 5 MP3s for quality review)
  TEST_LIMIT=5                Number of files to generate when TEST_MODE=true
  VOICE=ar-SA-ZariyahNeural   Default Arabic neural voice
  EN_VOICE=en-US-AriaNeural   Default English neural voice (for English lessons & words)
  PITCH=+10Hz                 Default warm child-friendly pitch shift
  RATE=-3%                    Default clear 3rd-grade reading rate
  SUBJECT_FILTER=all          Filter by subject/folder (e.g. all, arabic, math, islamic, words)
  OUTPUT_DIR=public/audio     Output root directory (mirrors to packs-data/g3/audio if present)
  CONCURRENCY=4               Parallel synthesis workers
  SKIP_EXISTING=false         Skip files that already exist and are non-empty
"""

import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

try:
    import edge_tts
except ImportError:
    edge_tts = None


REPO_ROOT = Path(__file__).resolve().parent.parent
SUBJECTS_DIR = REPO_ROOT / "src" / "data" / "subjects"

# Priority ordering so TEST_MODE=true generates 5 rich Arabic lessons first for quick evaluation
SUBJECT_ORDER = [
    "arabic.json",
    "islamic.json",
    "math.json",
    "science.json",
    "civic.json",
    "history_geo.json",
    "activity.json",
    "math_activity.json",
    "english.json",
    "wordsIndex.json",
]


@dataclass
class AudioJob:
    rel_audio_path: str  # e.g. "arabic/u1-l1.mp3" (relative to audio/)
    text: str
    lang: str            # "ar" or "en"
    source: str          # e.g. "arabic.json:u1-l1"
    kind: str            # "lesson" | "lesson_en" | "vocab" | "bilingual" | "words_index"


def env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def normalize_rel_audio_path(raw_path: str) -> Optional[str]:
    """Convert './audio/arabic/u1-l1.mp3' -> 'arabic/u1-l1.mp3'."""
    if not raw_path or not isinstance(raw_path, str):
        return None
    clean = raw_path.strip().replace("\\", "/")
    clean = re.sub(r"^\./+", "", clean)
    if clean.startswith("audio/"):
        clean = clean[len("audio/"):]
    if not clean.endswith(".mp3"):
        return None
    return clean


def smooth_punctuation_pauses(text: str, lang: str = "ar") -> str:
    """
    Smooths text punctuation so Neural TTS voices insert natural, unhurried breathing
    pauses after commas, colons, periods, and list separators without speaking symbols.
    """
    if not text:
        return ""

    t = text.strip()
    # Normalize unicode whitespace and line breaks into clean sentence pauses
    t = re.sub(r"[\r\n]+", ". ", t)
    t = re.sub(r"[•▪●◦]", "، " if lang == "ar" else ", ", t)

    # Remove decorative guillemets/quotes/brackets that can cause awkward prosody
    t = re.sub(r"[«»\"“”\[\]]", "", t)

    if lang == "ar":
        # Convert dashes and slashes between clauses into natural Arabic comma pauses
        t = re.sub(r"\s*[—–]\s*", "، ", t)
        t = re.sub(r"\s*/\s*", "، ", t)
        # Smooth comma/semicolon/colon pauses (double space + Arabic comma cues Neural TTS breather)
        t = re.sub(r"\s*([،؛:])\s*", r"\1  ", t)
        # Ensure clean sentence break pause after periods, Arabic question marks, exclamations
        t = re.sub(r"\s*([.؟!])\s*", r"\1 ... ", t)
        # Collapse excessive ellipses or spaces
        t = re.sub(r"(?:\s*\.\.\.\s*){2,}", " ... ", t)
        t = re.sub(r"[ \t]{3,}", "  ", t)
        t = t.strip(" .،؛")
        if t and t[-1] not in ".؟!":
            t += "."
    else:
        t = re.sub(r"\s*[—–/]\s*", ", ", t)
        t = re.sub(r"\s*([,;:])\s*", r"\1  ", t)
        t = re.sub(r"\s*([.?!])\s*", r"\1 ... ", t)
        t = re.sub(r"(?:\s*\.\.\.\s*){2,}", " ... ", t)
        t = re.sub(r"[ \t]{3,}", "  ", t)
        t = t.strip(" .,;")
        if t and t[-1] not in ".?!":
            t += "."

    return t


def collect_audio_jobs(subjects_dir: Path, subject_filter: str = "all") -> List[AudioJob]:
    """
    Scans all subject JSON files and `wordsIndex.json`, returning a deduplicated ordered
    list of AudioJob entries mapped 1-to-1 to exact existing MP3 filenames.
    """
    jobs: List[AudioJob] = []
    seen_paths = set()

    def add_job(raw_path: str, text: str, lang: str, source: str, kind: str) -> None:
        rel = normalize_rel_audio_path(raw_path)
        clean_text = (text or "").strip()
        if not rel or not clean_text or rel in seen_paths:
            return
        if subject_filter and subject_filter != "all":
            top_folder = rel.split("/")[0]
            if top_folder != subject_filter:
                return
        seen_paths.add(rel)
        jobs.append(AudioJob(rel_audio_path=rel, text=clean_text, lang=lang, source=source, kind=kind))

    # Build ordered list of JSON files
    all_json = sorted(subjects_dir.glob("*.json"))
    order_rank = {name: idx for idx, name in enumerate(SUBJECT_ORDER)}
    all_json.sort(key=lambda p: (order_rank.get(p.name, 999), p.name))

    # Pass 1: Collect all primary lesson audio files first (so TEST_MODE previews real lessons!)
    for jf in all_json:
        if jf.name == "wordsIndex.json":
            continue
        data = json.loads(jf.read_text(encoding="utf-8"))
        for unit in data.get("units", []):
            for lesson in unit.get("lessons", []):
                lid = lesson.get("id", "unknown")
                # Primary lesson explanation audio (always Arabic narration in this curriculum)
                if lesson.get("audioFile"):
                    lesson_text = (
                        lesson.get("audioText")
                        or (lesson.get("explanation") or {}).get("summary")
                        or lesson.get("title")
                        or ""
                    )
                    # Note: english.json audioText is Arabic guidance, while audioEnText is English
                    is_en_only = (
                        lesson.get("audioLang", "").lower().startswith("en")
                        and not re.search(r"[\u0600-\u06FF]", lesson_text)
                    )
                    add_job(
                        lesson["audioFile"],
                        lesson_text,
                        "en" if is_en_only else "ar",
                        f"{jf.name}:{lid}",
                        "lesson",
                    )

                # English pronunciation track (audio/english/u*-l*-en.mp3)
                en_text = lesson.get("audioEnText")
                en_file = lesson.get("audioEnFile")
                if not en_file and en_text and lesson.get("audioFile"):
                    # Derive exact existing convention: ./audio/english/u1-l1.mp3 -> ./audio/english/u1-l1-en.mp3
                    en_file = re.sub(r"\.mp3$", "-en.mp3", lesson["audioFile"])
                if en_file and en_text:
                    add_job(en_file, en_text, "en", f"{jf.name}:{lid}:en", "lesson_en")

    # Pass 2: Collect vocabulary & bilingual word MP3s from lessons
    for jf in all_json:
        if jf.name == "wordsIndex.json":
            continue
        data = json.loads(jf.read_text(encoding="utf-8"))
        for unit in data.get("units", []):
            for lesson in unit.get("lessons", []):
                lid = lesson.get("id", "unknown")
                exp = lesson.get("explanation") or {}
                for v in exp.get("vocabulary", []):
                    if v.get("audioFile") and v.get("word"):
                        add_job(v["audioFile"], v["word"], "ar", f"{jf.name}:{lid}:vocab", "vocab")
                for b in exp.get("bilingual", []):
                    if b.get("audioFile") and b.get("en"):
                        add_job(b["audioFile"], b["en"], "en", f"{jf.name}:{lid}:bilingual", "bilingual")

    # Pass 3: Catch any remaining word MP3s from wordsIndex.json
    words_index_path = subjects_dir / "wordsIndex.json"
    if words_index_path.exists():
        wdata = json.loads(words_index_path.read_text(encoding="utf-8"))
        if isinstance(wdata, dict):
            for lang_key, entries in wdata.items():
                lang = "en" if str(lang_key).lower().startswith("en") else "ar"
                if not isinstance(entries, list):
                    continue
                for item in entries:
                    af = item.get("audioFile")
                    word_text = item.get("word") or item.get("en") or ""
                    if af and word_text:
                        add_job(af, word_text, lang, f"wordsIndex:{lang_key}", "words_index")

    return jobs


def compress_to_64k_mono(ffmpeg_bin: str, src_mp3: Path, dst_mp3: Path) -> None:
    """
    Compresses raw TTS MP3 to 64kbps mono 24kHz MP3 with gentle loudness normalization
    and brief 120ms silence padding so playback never clips at start/end on Android WebView.
    """
    dst_mp3.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(src_mp3),
        "-af",
        "loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.15",
        "-ac",
        "1",
        "-ar",
        "24000",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "64k",
        "-write_xing",
        "1",
        str(dst_mp3),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({res.returncode}): {res.stderr.strip()}")


async def synthesize_one(
    job: AudioJob,
    *,
    ar_voice: str,
    en_voice: str,
    pitch: str,
    rate: str,
    output_dir: Path,
    mirror_dir: Optional[Path],
    ffmpeg_bin: Optional[str],
    skip_existing: bool,
    sem: asyncio.Semaphore,
) -> dict:
    dst_path = output_dir / job.rel_audio_path
    if skip_existing and dst_path.exists() and dst_path.stat().st_size > 512:
        return {"path": f"audio/{job.rel_audio_path}", "status": "skipped", "bytes": dst_path.stat().st_size}

    voice = en_voice if job.lang == "en" else ar_voice
    # Keep English words crisp & natural; apply warm pitch/rate to Arabic and gentle rate to English
    eff_pitch = pitch if job.lang == "ar" else "+0Hz"
    eff_rate = rate if job.lang == "ar" else "-5%"
    smoothed_text = smooth_punctuation_pauses(job.text, job.lang)

    async with sem:
        last_err = None
        for attempt in range(1, 4):
            try:
                with tempfile.TemporaryDirectory() as tmpdir:
                    raw_mp3 = Path(tmpdir) / "raw.mp3"
                    comm = edge_tts.Communicate(
                        text=smoothed_text,
                        voice=voice,
                        rate=eff_rate,
                        pitch=eff_pitch,
                    )
                    await comm.save(str(raw_mp3))

                    if not raw_mp3.exists() or raw_mp3.stat().st_size < 100:
                        raise RuntimeError("edge-tts produced empty MP3")

                    dst_path.parent.mkdir(parents=True, exist_ok=True)
                    if ffmpeg_bin:
                        await asyncio.to_thread(compress_to_64k_mono, ffmpeg_bin, raw_mp3, dst_path)
                    else:
                        shutil.copy2(raw_mp3, dst_path)

                    if mirror_dir is not None:
                        mirror_dst = mirror_dir / job.rel_audio_path
                        mirror_dst.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(dst_path, mirror_dst)

                    return {
                        "path": f"audio/{job.rel_audio_path}",
                        "source": job.source,
                        "lang": job.lang,
                        "voice": voice,
                        "pitch": eff_pitch,
                        "rate": eff_rate,
                        "status": "generated",
                        "bytes": dst_path.stat().st_size,
                    }
            except Exception as exc:
                last_err = str(exc)
                if attempt < 3:
                    await asyncio.sleep(1.5 * attempt)

        return {
            "path": f"audio/{job.rel_audio_path}",
            "source": job.source,
            "status": "failed",
            "error": last_err or "unknown error",
        }


def find_ffmpeg() -> Optional[str]:
    found = shutil.which("ffmpeg")
    if found:
        return found
    # Fallback to Remotion's bundled ffmpeg if present in workspace
    remotion_ff = REPO_ROOT / "promo-video" / "node_modules" / "@remotion" / "compositor-linux-x64-gnu" / "ffmpeg"
    if remotion_ff.exists():
        return str(remotion_ff)
    return None


async def run_batch(args: argparse.Namespace) -> int:
    if edge_tts is None and not args.dry_run:
        print("[ERROR] `edge-tts` is not installed. Run: pip install edge-tts", file=sys.stderr)
        return 1

    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin and not args.dry_run:
        print("[WARN] ffmpeg not found — MP3s will be saved directly without 64kbps mono re-encoding.")
    else:
        print(f"[INFO] Using ffmpeg: {ffmpeg_bin}")

    all_jobs = collect_audio_jobs(SUBJECTS_DIR, args.subject_filter)
    total_found = len(all_jobs)

    if args.test_mode:
        jobs = all_jobs[: args.test_limit]
        print(
            f"[TEST_MODE=true] Generating first {len(jobs)} of {total_found} mapped MP3 files "
            f"(voice={args.voice}, pitch={args.pitch}, rate={args.rate})"
        )
    else:
        jobs = all_jobs
        print(
            f"[TEST_MODE=false] Generating ALL {len(jobs)} mapped MP3 files "
            f"(voice={args.voice}, pitch={args.pitch}, rate={args.rate}, concurrency={args.concurrency})"
        )

    if args.dry_run:
        print(f"[DRY RUN] Total mapped audio files: {total_found} | Selected: {len(jobs)}")
        for j in jobs[:10]:
            preview = smooth_punctuation_pauses(j.text, j.lang)[:90]
            print(f"  - audio/{j.rel_audio_path} [{j.lang} | {j.kind}] -> {preview}...")
        return 0

    output_dir = Path(args.output_dir)
    if not output_dir.is_absolute():
        output_dir = REPO_ROOT / output_dir
    output_dir.mkdir(parents=True, exist_ok=True)

    mirror_dir = None
    pack_audio = REPO_ROOT / "packs-data" / "g3" / "audio"
    if args.mirror_pack and pack_audio.exists() and pack_audio.resolve() != output_dir.resolve():
        mirror_dir = pack_audio
        print(f"[INFO] Mirroring generated MP3s to local pack dir: {mirror_dir}")

    sem = asyncio.Semaphore(max(1, args.concurrency))
    started = time.time()
    results = []
    done = 0

    tasks = [
        asyncio.create_task(
            synthesize_one(
                job,
                ar_voice=args.voice,
                en_voice=args.en_voice,
                pitch=args.pitch,
                rate=args.rate,
                output_dir=output_dir,
                mirror_dir=mirror_dir,
                ffmpeg_bin=ffmpeg_bin,
                skip_existing=args.skip_existing,
                sem=sem,
            )
        )
        for job in jobs
    ]

    for coro in asyncio.as_completed(tasks):
        res = await coro
        results.append(res)
        done += 1
        if args.test_mode or done % 25 == 0 or done == len(jobs):
            status_tag = res.get("status", "?")
            size_kb = round(res.get("bytes", 0) / 1024, 1)
            print(f"[{done}/{len(jobs)}] {status_tag.upper():9s} {res['path']} ({size_kb} KB)")

    elapsed = round(time.time() - started, 1)
    generated = [r for r in results if r["status"] == "generated"]
    skipped = [r for r in results if r["status"] == "skipped"]
    failed = [r for r in results if r["status"] == "failed"]
    total_mb = round(sum(r.get("bytes", 0) for r in generated) / (1024 * 1024), 2)

    report = {
        "test_mode": args.test_mode,
        "voice": args.voice,
        "en_voice": args.en_voice,
        "pitch": args.pitch,
        "rate": args.rate,
        "total_mapped": total_found,
        "selected": len(jobs),
        "generated": len(generated),
        "skipped": len(skipped),
        "failed": len(failed),
        "generated_mb": total_mb,
        "elapsed_seconds": elapsed,
        "files": sorted(results, key=lambda x: x["path"]),
    }

    report_path = output_dir / "generation-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"\n[SUMMARY] Generated={len(generated)} ({total_mb} MB) | "
        f"Skipped={len(skipped)} | Failed={len(failed)} | Time={elapsed}s"
    )
    print(f"[REPORT] Saved -> {report_path}")

    if failed:
        print("[FAILED FILES]:", file=sys.stderr)
        for f in failed[:20]:
            print(f"  - {f['path']}: {f.get('error')}", file=sys.stderr)
        return 1
    return 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Regenerate curriculum MP3 files with high-quality human-like Edge Neural TTS."
    )
    parser.add_argument(
        "--test-mode",
        type=lambda s: str(s).lower() in ("1", "true", "yes", "on"),
        default=env_bool("TEST_MODE", True),
        help="When true (default), only generates the first TEST_LIMIT MP3 files.",
    )
    parser.add_argument(
        "--test-limit",
        type=int,
        default=int(os.environ.get("TEST_LIMIT", "5")),
        help="Number of files to generate in TEST_MODE (default: 5).",
    )
    parser.add_argument(
        "--voice",
        default=os.environ.get("VOICE", "ar-SA-ZariyahNeural"),
        help="Arabic Edge TTS voice (default: ar-SA-ZariyahNeural).",
    )
    parser.add_argument(
        "--en-voice",
        default=os.environ.get("EN_VOICE", "en-US-AriaNeural"),
        help="English Edge TTS voice for English lessons/words (default: en-US-AriaNeural).",
    )
    parser.add_argument(
        "--pitch",
        default=os.environ.get("PITCH", "+10Hz"),
        help="Pitch shift for Arabic voice (default: +10Hz).",
    )
    parser.add_argument(
        "--rate",
        default=os.environ.get("RATE", "-3%"),
        help="Speaking rate for Arabic voice (default: -3%%).",
    )
    parser.add_argument(
        "--subject-filter",
        default=os.environ.get("SUBJECT_FILTER", "all"),
        help="Filter by audio subfolder (all, arabic, math, science, islamic, civic, history_geo, english, activity, math_activity, words).",
    )
    parser.add_argument(
        "--output-dir",
        default=os.environ.get("OUTPUT_DIR", "public/audio"),
        help="Output directory root for generated MP3 files (default: public/audio).",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=int(os.environ.get("CONCURRENCY", "4")),
        help="Max concurrent synthesis workers (default: 4).",
    )
    parser.add_argument(
        "--skip-existing",
        action="store_true",
        default=env_bool("SKIP_EXISTING", False),
        help="Skip files that already exist and are non-empty.",
    )
    parser.add_argument(
        "--no-mirror-pack",
        dest="mirror_pack",
        action="store_false",
        default=True,
        help="Do not mirror generated MP3s into local packs-data/g3/audio.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="List mapped MP3 files and smoothed texts without calling edge-tts.",
    )
    return parser.parse_args()


if __name__ == "__main__":
    sys.exit(asyncio.run(run_batch(parse_args())))
