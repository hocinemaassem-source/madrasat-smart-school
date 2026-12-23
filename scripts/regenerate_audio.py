#!/usr/bin/env python3
"""
Batch Expressive Arabic/English Audio Generator using Google Gemini Native TTS API
(`google-genai` SDK + `gemini-2.5-flash-preview-tts`).

Features:
- Maps all 1,267 curriculum lessons, English tracks, and vocabulary words in
  `src/data/subjects/*.json` 1-to-1 to their exact existing MP3 filenames so zero links break.
- Prepends an expressive, warm, child-friendly Algerian 3rd-grade Arabic teacher acting prompt.
- Converts Gemini's native PCM/WAV audio cleanly via `ffmpeg` to 64kbps mono 24kHz MP3
  with loudness normalization (`loudnorm`) to keep the offline APK lightweight & crisp.
- Keeps `TEST_MODE=true` by default (generates only the first 5 MP3 samples for listening).
- Smart rate-limiting (configurable delay + exponential backoff on 429/503) and resumable
  upgrade tracking (`.gemini-tts-upgraded.json`) so large free-tier runs resume cleanly
  without re-generating already-upgraded files or accidentally skipping old robotic MP3s.

Environment Variables (or CLI flags):
  GEMINI_API_KEY               Required API key (read exclusively from environment)
  TEST_MODE=true|false         Default: true (first 5 MP3 samples only)
  TEST_LIMIT=5                 Number of files in TEST_MODE
  MODEL=gemini-2.5-flash-preview-tts
  VOICE=Aoede                  Warm expressive female voice (Aoede, Leda, Kore, Zephyr, etc.)
  MIN_DELAY_SEC=6.5            Delay between API requests (free-tier friendly RPM pacing)
  MAX_RETRIES=5                Exponential backoff retry limit on 429 / transient errors
  SUBJECT_FILTER=all           all | arabic | islamic | math | science | civic | history_geo | english | activity | math_activity | words
  OUTPUT_DIR=public/audio      Output root directory
  SKIP_EXISTING=true|false     Skip files already recorded as upgraded in .gemini-tts-upgraded.json
"""

import argparse
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None


REPO_ROOT = Path(__file__).resolve().parent.parent
SUBJECTS_DIR = REPO_ROOT / "src" / "data" / "subjects"

ARABIC_TEACHER_INSTRUCTION = (
    "اقرأ هذا النص التعليمي بصوت معلمة عربية حنونة ومرحة ومفعمة بالحماس "
    "لتلميذ في السنة الثالثة ابتدائي، بنطق فصيح سليم وتنفس طبيعي وإحساس دافئ بدون أي نبرة آلية:"
)

ENGLISH_TEACHER_INSTRUCTION = (
    "Read this educational English text in a warm, cheerful, enthusiastic female "
    "primary-school teacher voice for a 3rd-grade student, with clear natural pronunciation "
    "and gentle pacing without any robotic tone:"
)

# Priority ordering so TEST_MODE=true produces 5 rich Arabic lessons first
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
    rel_audio_path: str  # e.g. "arabic/u1-l1.mp3"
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
    if not raw_path or not isinstance(raw_path, str):
        return None
    clean = raw_path.strip().replace("\\", "/")
    clean = re.sub(r"^\./+", "", clean)
    if clean.startswith("audio/"):
        clean = clean[len("audio/"):]
    if not clean.endswith(".mp3"):
        return None
    return clean


def clean_text_for_tts(text: str) -> str:
    """Normalize whitespace and stray formatting while keeping Arabic diacritics & punctuation intact."""
    if not text:
        return ""
    t = text.strip()
    t = re.sub(r"[\r\n]+", " ", t)
    t = re.sub(r"\s{2,}", " ", t)
    return t


def build_tts_prompt(job: AudioJob) -> str:
    body = clean_text_for_tts(job.text)
    if job.lang == "en":
        return f"{ENGLISH_TEACHER_INSTRUCTION}\n\n{body}"
    return f"{ARABIC_TEACHER_INSTRUCTION}\n\n{body}"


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

    all_json = sorted(subjects_dir.glob("*.json"))
    order_rank = {name: idx for idx, name in enumerate(SUBJECT_ORDER)}
    all_json.sort(key=lambda p: (order_rank.get(p.name, 999), p.name))

    # Pass 1: Primary lessons first (so TEST_MODE previews real Arabic lessons)
    for jf in all_json:
        if jf.name == "wordsIndex.json":
            continue
        data = json.loads(jf.read_text(encoding="utf-8"))
        for unit in data.get("units", []):
            for lesson in unit.get("lessons", []):
                lid = lesson.get("id", "unknown")
                if lesson.get("audioFile"):
                    lesson_text = (
                        lesson.get("audioText")
                        or (lesson.get("explanation") or {}).get("summary")
                        or lesson.get("title")
                        or ""
                    )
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
                    en_file = re.sub(r"\.mp3$", "-en.mp3", lesson["audioFile"])
                if en_file and en_text:
                    add_job(en_file, en_text, "en", f"{jf.name}:{lid}:en", "lesson_en")

    # Pass 2: Vocabulary & bilingual word MP3s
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

    # Pass 3: Remaining entries in wordsIndex.json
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


def find_ffmpeg() -> Optional[str]:
    found = shutil.which("ffmpeg")
    if found:
        return found
    remotion_ff = REPO_ROOT / "promo-video" / "node_modules" / "@remotion" / "compositor-linux-x64-gnu" / "ffmpeg"
    if remotion_ff.exists():
        return str(remotion_ff)
    return None


def extract_audio_from_response(response) -> Tuple[bytes, str]:
    """Extract raw audio bytes & MIME type from a google-genai GenerateContentResponse."""
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        content = getattr(cand, "content", None)
        parts = getattr(content, "parts", None) or []
        for part in parts:
            inline = getattr(part, "inline_data", None)
            if inline and getattr(inline, "data", None):
                raw = inline.data
                if isinstance(raw, str):
                    raw = base64.b64decode(raw)
                mime = getattr(inline, "mime_type", None) or "audio/L16;codec=pcm;rate=24000"
                return bytes(raw), mime
    raise RuntimeError("Gemini TTS returned no inline audio data in response.")


def write_input_audio(raw_bytes: bytes, mime_type: str, tmpdir: Path) -> Path:
    """
    Wraps raw PCM linear16 (`audio/L16;codec=pcm;rate=24000`) into a standard WAV container
    so ffmpeg encodes it reliably across all platforms. Passes WAV/MP3/OGG straight through.
    """
    ml = (mime_type or "").lower()
    is_wav = raw_bytes[:4] == b"RIFF" or "wav" in ml
    is_mp3 = raw_bytes[:3] == b"ID3" or (len(raw_bytes) >= 2 and raw_bytes[0] == 0xFF and (raw_bytes[1] & 0xE0) == 0xE0) or "mpeg" in ml or "mp3" in ml

    if is_wav:
        p = tmpdir / "input.wav"
        p.write_bytes(raw_bytes)
        return p
    if is_mp3:
        p = tmpdir / "input.mp3"
        p.write_bytes(raw_bytes)
        return p

    # Default: Gemini native TTS returns signed 16-bit little-endian mono PCM (24000 Hz)
    rate_match = re.search(r"rate=(\d+)", ml)
    sample_rate = int(rate_match.group(1)) if rate_match else 24000
    ch_match = re.search(r"channels=(\d+)", ml)
    channels = int(ch_match.group(1)) if ch_match else 1

    wav_path = tmpdir / "input.wav"
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)  # 16-bit PCM
        wf.setframerate(sample_rate)
        wf.writeframes(raw_bytes)
    return wav_path


def transcode_to_64k_mono_mp3(ffmpeg_bin: str, src_audio: Path, dst_mp3: Path) -> None:
    """Transcode Gemini TTS audio cleanly to 64kbps mono 24kHz MP3 with normalized loudness."""
    dst_mp3.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(src_audio),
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


def parse_retry_delay_seconds(err_text: str) -> Optional[float]:
    m = re.search(r"retry(?:\s+in|\s+after|Delay[\"']?\s*[:=]\s*[\"']?)?\s*(\d+(?:\.\d+)?)\s*s", err_text, re.I)
    if m:
        return min(120.0, max(5.0, float(m.group(1)) + 2.0))
    return None


def load_upgrade_tracker(tracker_path: Path) -> Dict[str, dict]:
    if tracker_path.exists():
        try:
            data = json.loads(tracker_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def save_upgrade_tracker(tracker_path: Path, tracker: Dict[str, dict]) -> None:
    tracker_path.parent.mkdir(parents=True, exist_ok=True)
    tracker_path.write_text(json.dumps(tracker, ensure_ascii=False, indent=2), encoding="utf-8")


def call_gemini_tts_api(client, job: AudioJob, *, model: str, voice: str) -> Tuple[bytes, str]:
    """Invoke Gemini Native TTS strictly with the pinned model and prebuilt voice."""
    prompt = build_tts_prompt(job)
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(
                        voice_name=voice,
                    )
                )
            ),
        ),
    )
    return extract_audio_from_response(response)


class QuotaExhaustedError(RuntimeError):
    """Raised when Gemini API daily quota or sustained 429 rate-limit is reached."""


def is_daily_quota_error(err_text: str) -> bool:
    up = err_text.upper()
    if not any(k in up for k in ("429", "RESOURCE_EXHAUSTED", "QUOTA")):
        return False
    return any(
        marker in up
        for marker in (
            "PERDAY",
            "PER_DAY",
            "REQUESTSPERDAY",
            "REQUESTS_PER_DAY",
            "RPD",
            "DAILY",
            "LIMIT: 0",
            "LIMIT=0",
            "BILLING",
        )
    )


def git_checkpoint_commit_push(
    output_dir: Path,
    *,
    voice: str,
    batch_new: int,
    total_upgraded: int,
    total_found: int,
    reason: str = "checkpoint",
) -> bool:
    """Force-stage upgraded MP3s + resume tracker and commit/push safely to origin."""
    try:
        rel_out = str(output_dir.resolve().relative_to(REPO_ROOT.resolve()))
    except ValueError:
        rel_out = str(output_dir)

    print(
        f"\n[CHECKPOINT] Saving progress ({reason}): +{batch_new} new MP3s "
        f"({total_upgraded}/{total_found} total upgraded)...",
        flush=True,
    )

    add_res = subprocess.run(
        ["git", "add", "-f", rel_out],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    if add_res.returncode != 0:
        print(f"[CHECKPOINT WARN] git add failed: {add_res.stderr.strip()}", file=sys.stderr, flush=True)
        return False

    diff_res = subprocess.run(
        ["git", "diff", "--cached", "--quiet"],
        cwd=str(REPO_ROOT),
    )
    if diff_res.returncode == 0:
        print("[CHECKPOINT] No new file changes to commit.", flush=True)
        return True

    msg = (
        f"chore(audio): Gemini TTS ({voice}) {reason} +{batch_new} MP3s "
        f"[{total_upgraded}/{total_found}] [skip ci]"
    )
    commit_res = subprocess.run(
        ["git", "commit", "-m", msg],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    if commit_res.returncode != 0:
        print(f"[CHECKPOINT WARN] git commit failed: {commit_res.stderr.strip()}", file=sys.stderr, flush=True)
        return False

    for push_try in range(1, 4):
        push_res = subprocess.run(
            ["git", "push"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
        )
        if push_res.returncode == 0:
            print(f"[CHECKPOINT OK] Pushed commit: {msg}", flush=True)
            return True
        print(
            f"[CHECKPOINT WARN] git push attempt {push_try} failed ({push_res.stderr.strip()}); "
            f"trying git pull --rebase...",
            file=sys.stderr,
            flush=True,
        )
        subprocess.run(
            ["git", "pull", "--rebase", "--autostash"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
        )
        time.sleep(2 * push_try)

    print("[CHECKPOINT ERROR] Failed to push checkpoint after 3 attempts.", file=sys.stderr, flush=True)
    return False


def synthesize_with_gemini(
    client,
    job: AudioJob,
    *,
    model: str,
    voice: str,
    ffmpeg_bin: str,
    output_dir: Path,
    mirror_dir: Optional[Path],
    max_retries: int,
) -> dict:
    dst_path = output_dir / job.rel_audio_path
    last_err = None
    hit_rate_limit = False

    for attempt in range(1, max_retries + 1):
        try:
            raw_bytes, mime_type = call_gemini_tts_api(client, job, model=model, voice=voice)
            if len(raw_bytes) < 200:
                raise RuntimeError(f"Audio payload unexpectedly small ({len(raw_bytes)} bytes)")

            with tempfile.TemporaryDirectory() as tmpdir:
                in_path = write_input_audio(raw_bytes, mime_type, Path(tmpdir))
                transcode_to_64k_mono_mp3(ffmpeg_bin, in_path, dst_path)

            if mirror_dir is not None:
                mirror_dst = mirror_dir / job.rel_audio_path
                mirror_dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(dst_path, mirror_dst)

            return {
                "path": f"audio/{job.rel_audio_path}",
                "source": job.source,
                "lang": job.lang,
                "model": model,
                "voice": voice,
                "mime_in": mime_type,
                "status": "generated",
                "bytes": dst_path.stat().st_size,
            }
        except Exception as exc:
            last_err = str(exc)
            err_up = last_err.upper()

            # Immediately detect daily quota exhaustion so we save progress cleanly instead of wasting retries
            if is_daily_quota_error(last_err):
                raise QuotaExhaustedError(last_err) from exc

            is_permanent = any(
                k in err_up
                for k in ("INVALID_ARGUMENT", "PERMISSION_DENIED", "UNAUTHENTICATED", "NOT_FOUND", "API_KEY_INVALID")
            ) and "429" not in err_up and "RESOURCE_EXHAUSTED" not in err_up
            if is_permanent:
                print(f"  [ERROR] Permanent API error on audio/{job.rel_audio_path}: {last_err}", file=sys.stderr, flush=True)
                break

            is_rate_limit = any(k in err_up for k in ("429", "RESOURCE_EXHAUSTED", "RATE", "QUOTA", "503", "UNAVAILABLE"))
            if is_rate_limit and any(k in err_up for k in ("429", "RESOURCE_EXHAUSTED", "QUOTA")):
                hit_rate_limit = True

            if attempt < max_retries:
                suggested = parse_retry_delay_seconds(last_err)
                backoff = suggested if suggested else min(90.0, (15.0 if is_rate_limit else 4.0) * (2 ** (attempt - 1)))
                print(
                    f"  [RETRY {attempt}/{max_retries - 1}] audio/{job.rel_audio_path} "
                    f"({('rate-limit' if is_rate_limit else 'transient')}): sleeping {backoff:.1f}s...",
                    flush=True,
                )
                time.sleep(backoff)
            else:
                if hit_rate_limit:
                    raise QuotaExhaustedError(last_err) from exc
                break

    return {
        "path": f"audio/{job.rel_audio_path}",
        "source": job.source,
        "status": "failed",
        "error": last_err or "unknown error",
    }


def is_job_already_upgraded(output_dir: Path, job: AudioJob, tracker: Dict[str, dict]) -> bool:
    rel_key = f"audio/{job.rel_audio_path}"
    dst_path = output_dir / job.rel_audio_path
    return dst_path.exists() and dst_path.stat().st_size > 1024 and rel_key in tracker


def run_batch(args: argparse.Namespace) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(line_buffering=True)

    normalized_filter = (args.subject_filter or "").strip().lower()
    if not normalized_filter:
        normalized_filter = "all"

    all_jobs = collect_audio_jobs(SUBJECTS_DIR, normalized_filter)
    total_found = len(all_jobs)

    if args.test_mode:
        jobs = all_jobs[: args.test_limit]
        print(
            f"[TEST_MODE=true] Generating first {len(jobs)} of {total_found} mapped MP3s "
            f"(model={args.model}, voice={args.voice})",
            flush=True,
        )
    else:
        jobs = all_jobs
        print(
            f"[TEST_MODE=false] Processing ALL {len(jobs)} mapped MP3s "
            f"(filter={normalized_filter}, model={args.model}, voice={args.voice}, "
            f"delay={args.min_delay}s, skip_existing={args.skip_existing}, "
            f"checkpoint_every={args.checkpoint_every}, auto_commit={args.auto_commit})",
            flush=True,
        )

    output_dir = Path(args.output_dir)
    if not output_dir.is_absolute():
        output_dir = REPO_ROOT / output_dir
    output_dir.mkdir(parents=True, exist_ok=True)

    tracker_path = output_dir / ".gemini-tts-upgraded.json"
    tracker = load_upgrade_tracker(tracker_path)
    already_done_count = sum(1 for j in jobs if args.skip_existing and is_job_already_upgraded(output_dir, j, tracker))
    pending_count = len(jobs) - already_done_count

    if args.dry_run:
        print(
            f"[DRY RUN] Total mapped audio files: {total_found} | Selected: {len(jobs)} | "
            f"Already upgraded: {already_done_count} | Pending: {pending_count}"
        )
        for j in jobs[:5]:
            print(f"  - audio/{j.rel_audio_path} [{j.lang} | {j.kind}]")
            print(f"    Prompt: {build_tts_prompt(j)[:150]}...")
        return 0

    print(
        f"[INFO] Loaded resume tracker: {len(tracker)}/{total_found} files upgraded overall "
        f"({already_done_count} skipped, {pending_count} pending in this selection).",
        flush=True,
    )

    # Zero-API-call early exit once all target files are complete
    if pending_count == 0:
        print(
            f"[ALL COMPLETE] All {len(jobs)}/{total_found} MP3 files are already upgraded with "
            f"{args.model} ({args.voice}). Exiting immediately with 0 API calls!",
            flush=True,
        )
        report = {
            "engine": "google-genai-gemini-tts",
            "backend": "gemini-developer-api",
            "model": args.model,
            "voice": args.voice,
            "test_mode": args.test_mode,
            "subject_filter": normalized_filter,
            "stopped_reason": "already_complete",
            "stop_detail": "All mapped audio files are already upgraded. Zero API calls consumed.",
            "total_mapped": total_found,
            "selected": len(jobs),
            "generated_this_run": 0,
            "skipped_this_run": len(jobs),
            "failed_this_run": 0,
            "total_upgraded_overall": len(tracker),
            "remaining_overall": max(0, total_found - len(tracker)),
            "generated_mb": 0.0,
            "elapsed_seconds": 0.0,
            "files": [],
        }
        if args.report_path:
            report_path = Path(args.report_path)
            if not report_path.is_absolute():
                report_path = REPO_ROOT / report_path
        else:
            report_path = (output_dir / "generation-report.json") if args.test_mode else (REPO_ROOT / "audio-generation-report.json")
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[REPORT] Saved -> {report_path}", flush=True)
        return 0

    if genai is None or types is None:
        print("[ERROR] `google-genai` SDK is not installed. Run: pip install google-genai", file=sys.stderr)
        return 1

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("[ERROR] GEMINI_API_KEY environment variable is not set.", file=sys.stderr)
        return 1

    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin:
        print("[ERROR] `ffmpeg` is required to convert Gemini TTS audio to 64kbps mono MP3.", file=sys.stderr)
        return 1
    print(f"[INFO] Using ffmpeg: {ffmpeg_bin}", flush=True)

    mirror_dir = None
    pack_audio = REPO_ROOT / "packs-data" / "g3" / "audio"
    if args.mirror_pack and pack_audio.exists() and pack_audio.resolve() != output_dir.resolve():
        mirror_dir = pack_audio
        print(f"[INFO] Mirroring generated MP3s to local pack dir: {mirror_dir}", flush=True)

    use_vertex_express = env_bool("USE_VERTEXAI", False)
    effective_model = args.model
    if use_vertex_express:
        print(f"[INFO] Using Vertex AI Express Mode (model={effective_model})", flush=True)
        client = genai.Client(vertexai=True, api_key=api_key)
    else:
        # google-genai >= 3.0.0 defaults to v1; Gemini TTS models & speech_config require v1beta
        print(f"[INFO] Using Gemini Developer API v1beta (model={effective_model})", flush=True)
        client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})

    started = time.time()
    max_runtime_sec = max(0.0, args.max_runtime_minutes * 60.0)
    results = []
    last_call_ts = 0.0
    unsaved_generated = 0
    stopped_reason = "completed"
    stop_detail = ""

    for idx, job in enumerate(jobs, start=1):
        rel_key = f"audio/{job.rel_audio_path}"
        dst_path = output_dir / job.rel_audio_path

        # Resume support: skip files already upgraded with Gemini TTS
        if args.skip_existing and dst_path.exists() and dst_path.stat().st_size > 1024:
            if rel_key in tracker:
                res = {"path": rel_key, "status": "skipped", "bytes": dst_path.stat().st_size}
                results.append(res)
                if args.test_mode or idx % 50 == 0 or idx == len(jobs):
                    print(f"[{idx}/{len(jobs)}] SKIPPED   {rel_key} (already Gemini-upgraded)", flush=True)
                continue

        # Stop cleanly before GitHub Actions hard job timeout so all work is committed
        if not args.test_mode and max_runtime_sec > 0 and (time.time() - started) >= max_runtime_sec:
            stopped_reason = "max_runtime_reached"
            stop_detail = f"Reached safe runtime ceiling ({args.max_runtime_minutes:.0f} min)."
            print(f"\n[TIME STOP] {stop_detail} Saving progress cleanly...", flush=True)
            break

        # Respect free-tier RPM rate limit between consecutive API calls
        if last_call_ts > 0 and args.min_delay > 0:
            elapsed_since = time.time() - last_call_ts
            if elapsed_since < args.min_delay:
                time.sleep(args.min_delay - elapsed_since)

        last_call_ts = time.time()
        try:
            res = synthesize_with_gemini(
                client,
                job,
                model=effective_model,
                voice=args.voice,
                ffmpeg_bin=ffmpeg_bin,
                output_dir=output_dir,
                mirror_dir=mirror_dir,
                max_retries=args.max_retries,
            )
        except QuotaExhaustedError as qerr:
            stopped_reason = "daily_quota_reached"
            stop_detail = str(qerr)
            print(
                f"\n[QUOTA STOP] Gemini API quota/rate limit reached at [{idx}/{len(jobs)}] ({rel_key}):\n"
                f"  {stop_detail}\n"
                f"  Saving all generated files so nothing is lost. Re-run the workflow later to resume automatically!",
                flush=True,
            )
            break

        results.append(res)

        if res["status"] == "generated":
            effective_model = res.get("model", effective_model)
            tracker[rel_key] = {
                "model": effective_model,
                "voice": args.voice,
                "bytes": res["bytes"],
                "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            # Persist tracker incrementally so interrupted runs can resume immediately
            save_upgrade_tracker(tracker_path, tracker)
            unsaved_generated += 1

        size_kb = round(res.get("bytes", 0) / 1024, 1)
        print(f"[{idx}/{len(jobs)}] {res['status'].upper():9s} {rel_key} ({size_kb} KB)", flush=True)

        # Auto git commit & push checkpoint every N newly generated files
        if (
            args.auto_commit
            and not args.test_mode
            and args.checkpoint_every > 0
            and unsaved_generated >= args.checkpoint_every
        ):
            pushed = git_checkpoint_commit_push(
                output_dir,
                voice=args.voice,
                batch_new=unsaved_generated,
                total_upgraded=len(tracker),
                total_found=total_found,
                reason="checkpoint",
            )
            if pushed:
                unsaved_generated = 0

    # Final checkpoint push for any remaining newly generated files (including quota/time stops)
    if args.auto_commit and not args.test_mode and unsaved_generated > 0:
        reason_label = (
            "quota-stop"
            if stopped_reason == "daily_quota_reached"
            else ("time-stop" if stopped_reason == "max_runtime_reached" else "final")
        )
        pushed = git_checkpoint_commit_push(
            output_dir,
            voice=args.voice,
            batch_new=unsaved_generated,
            total_upgraded=len(tracker),
            total_found=total_found,
            reason=reason_label,
        )
        if pushed:
            unsaved_generated = 0

    elapsed = round(time.time() - started, 1)
    generated = [r for r in results if r["status"] == "generated"]
    skipped = [r for r in results if r["status"] == "skipped"]
    failed = [r for r in results if r["status"] == "failed"]
    total_mb = round(sum(r.get("bytes", 0) for r in generated) / (1024 * 1024), 2)
    remaining = max(0, total_found - len(tracker))

    report = {
        "engine": "google-genai-gemini-tts",
        "backend": "vertexai-express" if use_vertex_express else "gemini-developer-api",
        "model": effective_model,
        "voice": args.voice,
        "test_mode": args.test_mode,
        "subject_filter": normalized_filter,
        "stopped_reason": stopped_reason,
        "stop_detail": stop_detail,
        "total_mapped": total_found,
        "selected": len(jobs),
        "generated_this_run": len(generated),
        "skipped_this_run": len(skipped),
        "failed_this_run": len(failed),
        "total_upgraded_overall": len(tracker),
        "remaining_overall": remaining,
        "generated_mb": total_mb,
        "elapsed_seconds": elapsed,
        "files": results,
    }

    if args.report_path:
        report_path = Path(args.report_path)
        if not report_path.is_absolute():
            report_path = REPO_ROOT / report_path
    else:
        report_path = (output_dir / "generation-report.json") if args.test_mode else (REPO_ROOT / "audio-generation-report.json")
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"\n[SUMMARY] Status={stopped_reason} | Generated={len(generated)} ({total_mb} MB) | "
        f"Skipped={len(skipped)} | Failed={len(failed)} | "
        f"Overall={len(tracker)}/{total_found} (Remaining={remaining}) | Time={elapsed}s",
        flush=True,
    )
    print(f"[REPORT] Saved -> {report_path}", flush=True)

    # Graceful exit (0) on daily quota / max runtime stop once progress is saved
    if stopped_reason in ("daily_quota_reached", "max_runtime_reached"):
        return 0

    if failed:
        print("[FAILED FILES]:", file=sys.stderr)
        for f in failed[:20]:
            print(f"  - {f['path']}: {f.get('error')}", file=sys.stderr)
        return 1
    return 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Regenerate curriculum MP3 files with Google Gemini Native TTS."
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
        "--model",
        default=os.environ.get("MODEL", "gemini-2.5-flash-preview-tts"),
        help="Gemini TTS model (default: gemini-2.5-flash-preview-tts).",
    )
    parser.add_argument(
        "--voice",
        default=os.environ.get("VOICE", "Aoede"),
        help="Gemini prebuilt voice name (default: Aoede; also Leda, Kore, Zephyr, Sulafat).",
    )
    parser.add_argument(
        "--min-delay",
        type=float,
        default=float(os.environ.get("MIN_DELAY_SEC", "6.5")),
        help="Minimum delay in seconds between API calls for free-tier RPM safety (default: 6.5).",
    )
    parser.add_argument(
        "--max-retries",
        type=int,
        default=int(os.environ.get("MAX_RETRIES", "5")),
        help="Max exponential backoff retries per file (default: 5).",
    )
    parser.add_argument(
        "--subject-filter",
        default=os.environ.get("SUBJECT_FILTER", ""),
        help="Filter by audio subfolder (empty or 'all' for all 1,267 files; or arabic, islamic, math, science, civic, history_geo, english, activity, math_activity, words).",
    )
    parser.add_argument(
        "--output-dir",
        default=os.environ.get("OUTPUT_DIR", "public/audio"),
        help="Output directory root for generated MP3 files (default: public/audio).",
    )
    parser.add_argument(
        "--skip-existing",
        type=lambda s: str(s).lower() in ("1", "true", "yes", "on"),
        default=env_bool("SKIP_EXISTING", True),
        help="Skip files already recorded in .gemini-tts-upgraded.json (default: true).",
    )
    parser.add_argument(
        "--checkpoint-every",
        type=int,
        default=int(os.environ.get("CHECKPOINT_EVERY", "50")),
        help="Auto-commit & push every N newly generated files when --auto-commit is active (default: 50).",
    )
    parser.add_argument(
        "--auto-commit",
        type=lambda s: str(s).lower() in ("1", "true", "yes", "on"),
        default=env_bool("AUTO_COMMIT", False),
        help="Automatically git add/commit/push checkpoints during full batch runs (default: false).",
    )
    parser.add_argument(
        "--max-runtime-minutes",
        type=float,
        default=float(os.environ.get("MAX_RUNTIME_MINUTES", "320")),
        help="Gracefully stop and commit progress after N minutes (default: 320, safely under GH 360m limit).",
    )
    parser.add_argument(
        "--report-path",
        default=os.environ.get("REPORT_PATH", ""),
        help="Optional explicit path for generation-report.json.",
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
        help="Verify all 1,267 mapped MP3 filenames and prompts without calling Gemini API.",
    )
    return parser.parse_args()


if __name__ == "__main__":
    sys.exit(run_batch(parse_args()))
