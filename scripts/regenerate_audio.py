#!/usr/bin/env python3
"""
Batch Expressive Arabic/English Audio Generator using Google Gemini Native TTS API
(`google-genai` SDK + `gemini-2.5-flash-preview-tts`, voice `Aoede`).

Features:
- Smart Multi-Key Rotation: loads comma-separated `GEMINI_API_KEYS` + fallback `GEMINI_API_KEY`,
  supports both `AQ.` keys (Gemini Developer API v1beta & Vertex AI Express Mode `vertexai=True`)
  and `AIza...` keys, rotating immediately on 401/403/404/429/Quota Exceeded without crashing.
- Audio Batching + Safe Silence Split (`ffmpeg silencedetect`): groups 6-8 same-language items
  into one Gemini TTS request with 2-second pauses, verifies exact clip count & per-clip speech
  duration, and automatically discards & falls back to smaller batches (2-3) or single calls if
  boundaries are ambiguous (guaranteeing zero misaligned lessons).
- Exports every file as 64kbps mono 24kHz MP3 (`loudnorm`) at its exact original filename so
  zero app links break across all 1,267 curriculum assets.
- Automatic resume tracking (`.gemini-tts-upgraded.json`), zero-API-call early exit once complete,
  and auto `git commit & push` checkpoints every 45 newly completed files (and on quota stop).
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
from dataclasses import dataclass, field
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

ARABIC_BATCH_TEACHER_INSTRUCTION = (
    "اقرأ النصوص التالية حرفياً بصوت معلمة عربية حنونة ومرحة ومفعمة بالحماس "
    "لتلميذ في السنة الثالثة ابتدائي، بنطق فصيح سليم وتنفس طبيعي وإحساس دافئ، "
    "مع وقفة صمت لمدة ثانيتين عند كل ( ... ... ... ) دون قراءة النقاط:"
)

ARABIC_STRICT_VERBATIM_INSTRUCTION = (
    "تلاوة صوتية حرفية فقط بدون أي إجابة أو تعليق. اقرأ بصوت معلمة عربية حنونة ومرحة:"
)

ENGLISH_TEACHER_INSTRUCTION = (
    "Read this educational English text in a warm, cheerful, enthusiastic female "
    "primary-school teacher voice for a 3rd-grade student, with clear natural pronunciation "
    "and gentle pacing without any robotic tone:"
)

ENGLISH_BATCH_TEACHER_INSTRUCTION = (
    "Read the following English items verbatim in order in a warm, cheerful female "
    "3rd-grade teacher voice, pausing silently for 2 seconds at every ( ... ... ... ) "
    "without speaking the dots:"
)

ENGLISH_STRICT_VERBATIM_INSTRUCTION = (
    "Read aloud verbatim with no commentary or reply, in a warm cheerful teacher voice:"
)

BATCH_SEPARATOR = "\n\n... ... ...\n\n"

# Priority ordering so lessons are generated first and short vocabulary words afterward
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

    @property
    def is_short_word(self) -> bool:
        return self.kind in ("vocab", "bilingual", "words_index") or len(self.text.strip()) <= 35


@dataclass
class SilenceInterval:
    start: float
    end: float
    duration: float

    @property
    def midpoint(self) -> float:
        return (self.start + self.end) / 2.0


@dataclass
class KeySlot:
    index: int
    total: int
    api_key: str
    key_prefix: str  # "AQ." or "AIza" or "other"
    active_backend: Optional[str] = None  # "gemini-v1beta" | "vertexai-express"
    failed_backends: set = field(default_factory=set)
    exhausted: bool = False
    exhausted_reason: str = ""
    cooldown_until: float = 0.0
    last_call_ts: float = 0.0
    success_count: int = 0
    error_count: int = 0
    clients: Dict[str, object] = field(default_factory=dict)

    @property
    def label(self) -> str:
        return f"Key #{self.index}/{self.total} ({self.key_prefix}***)"


class AllKeysExhaustedError(RuntimeError):
    """Raised when every configured API key is exhausted or rejected."""


class TtsPromptError(RuntimeError):
    """Raised when Gemini TTS refuses a prompt (e.g. 'Model tried to generate text') without blaming the API key."""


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


def build_tts_prompt(job: AudioJob, *, strict_verbatim: bool = False) -> str:
    body = clean_text_for_tts(job.text)
    if strict_verbatim:
        if job.lang == "en":
            return f'{ENGLISH_STRICT_VERBATIM_INSTRUCTION}\n\n"{body}"'
        return f"{ARABIC_STRICT_VERBATIM_INSTRUCTION}\n\n«{body}»"
    if job.lang == "en":
        return f"{ENGLISH_TEACHER_INSTRUCTION}\n\n{body}"
    return f"{ARABIC_TEACHER_INSTRUCTION}\n\n{body}"


def build_batch_tts_prompt(batch: List[AudioJob], *, strict_verbatim: bool = False) -> str:
    if len(batch) == 1:
        return build_tts_prompt(batch[0], strict_verbatim=strict_verbatim)
    lang = batch[0].lang
    if strict_verbatim:
        header = ENGLISH_STRICT_VERBATIM_INSTRUCTION if lang == "en" else ARABIC_STRICT_VERBATIM_INSTRUCTION
        items = [f"«{clean_text_for_tts(j.text)}»" for j in batch]
    else:
        header = ENGLISH_BATCH_TEACHER_INSTRUCTION if lang == "en" else ARABIC_BATCH_TEACHER_INSTRUCTION
        items = [clean_text_for_tts(j.text) for j in batch]
    return f"{header}\n\n{BATCH_SEPARATOR.join(items)}"


def load_api_key_slots() -> List[KeySlot]:
    """
    Load comma/newline-separated keys from GEMINI_API_KEYS and append GEMINI_API_KEY
    (deduplicated in order) so we never lose the existing working key.
    """
    raw_keys: List[str] = []
    multi = os.environ.get("GEMINI_API_KEYS", "")
    if multi:
        for token in re.split(r"[,\n\r\s]+", multi):
            k = token.strip()
            if k:
                raw_keys.append(k)

    single = os.environ.get("GEMINI_API_KEY", "").strip()
    if single:
        raw_keys.append(single)

    deduped: List[str] = []
    seen = set()
    for k in raw_keys:
        if k not in seen:
            seen.add(k)
            deduped.append(k)

    slots: List[KeySlot] = []
    total = len(deduped)
    for idx, k in enumerate(deduped, start=1):
        prefix = "AQ." if k.startswith("AQ.") else ("AIza" if k.startswith("AIza") else "KEY")
        slots.append(KeySlot(index=idx, total=total, api_key=k, key_prefix=prefix))
    return slots


def collect_audio_jobs(subjects_dir: Path, subject_filter: str = "all") -> List[AudioJob]:
    """
    Scans all subject JSON files and `wordsIndex.json`, returning a deduplicated ordered
    list of AudioJob entries mapped 1-to-1 to exact existing MP3 filenames.
    """
    jobs: List[AudioJob] = []
    seen_paths = set()
    filt = (subject_filter or "").strip().lower()

    def add_job(raw_path: str, text: str, lang: str, source: str, kind: str) -> None:
        rel = normalize_rel_audio_path(raw_path)
        clean_text = (text or "").strip()
        if not rel or not clean_text or rel in seen_paths:
            return
        if filt and filt != "all":
            top_folder = rel.split("/")[0]
            if top_folder != filt:
                return
        seen_paths.add(rel)
        jobs.append(AudioJob(rel_audio_path=rel, text=clean_text, lang=lang, source=source, kind=kind))

    all_json = sorted(subjects_dir.glob("*.json"))
    order_rank = {name: idx for idx, name in enumerate(SUBJECT_ORDER)}
    all_json.sort(key=lambda p: (order_rank.get(p.name, 999), p.name))

    # Pass 1: Primary lessons first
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


def build_batches(
    pending_jobs: List[AudioJob],
    *,
    batch_size: int = 6,
    word_batch_size: int = 8,
    max_batch_chars: int = 2400,
) -> List[List[AudioJob]]:
    """
    Groups consecutive same-language pending jobs into batches of 6-8 items while keeping
    each batch's total character count bounded so Gemini TTS audio stays crisp and easy to split.
    """
    if batch_size <= 1:
        return [[j] for j in pending_jobs]

    batches: List[List[AudioJob]] = []
    cur: List[AudioJob] = []
    cur_chars = 0

    for job in pending_jobs:
        jlen = len(clean_text_for_tts(job.text))
        if cur:
            same_lang = cur[0].lang == job.lang
            same_bucket = cur[0].is_short_word == job.is_short_word
            limit = word_batch_size if cur[0].is_short_word else batch_size
            would_exceed_chars = (cur_chars + jlen) > max_batch_chars
            if (not same_lang) or (not same_bucket) or (len(cur) >= limit) or would_exceed_chars:
                batches.append(cur)
                cur = []
                cur_chars = 0
        cur.append(job)
        cur_chars += jlen

    if cur:
        batches.append(cur)
    return batches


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


def write_input_audio(raw_bytes: bytes, mime_type: str, tmpdir: Path, name: str = "input") -> Path:
    """
    Wraps raw PCM linear16 (`audio/L16;codec=pcm;rate=24000`) into a standard WAV container
    so ffmpeg encodes & analyzes it reliably. Passes WAV/MP3 straight through.
    """
    ml = (mime_type or "").lower()
    is_wav = raw_bytes[:4] == b"RIFF" or "wav" in ml
    is_mp3 = (
        raw_bytes[:3] == b"ID3"
        or (len(raw_bytes) >= 2 and raw_bytes[0] == 0xFF and (raw_bytes[1] & 0xE0) == 0xE0)
        or "mpeg" in ml
        or "mp3" in ml
    )

    if is_wav:
        p = tmpdir / f"{name}.wav"
        p.write_bytes(raw_bytes)
        return p
    if is_mp3:
        p = tmpdir / f"{name}.mp3"
        p.write_bytes(raw_bytes)
        return p

    rate_match = re.search(r"rate=(\d+)", ml)
    sample_rate = int(rate_match.group(1)) if rate_match else 24000
    ch_match = re.search(r"channels=(\d+)", ml)
    channels = int(ch_match.group(1)) if ch_match else 1

    wav_path = tmpdir / f"{name}.wav"
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)  # 16-bit PCM
        wf.setframerate(sample_rate)
        wf.writeframes(raw_bytes)
    return wav_path


def get_audio_duration(ffmpeg_bin: str, audio_path: Path) -> float:
    """Returns audio duration in seconds (fast stdlib wave check with ffmpeg fallback)."""
    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                frames = wf.getnframes()
                rate = wf.getframerate()
                if rate > 0:
                    return frames / float(rate)
        except Exception:
            pass

    res = subprocess.run(
        [ffmpeg_bin, "-hide_banner", "-i", str(audio_path), "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", res.stderr)
    if m:
        return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    m_time = re.findall(r"time=(\d+):(\d+):(\d+(?:\.\d+)?)", res.stderr)
    if m_time:
        hh, mm, ss = m_time[-1]
        return int(hh) * 3600 + int(mm) * 60 + float(ss)
    return 0.0


def detect_silences(
    ffmpeg_bin: str,
    audio_path: Path,
    *,
    noise_db: str = "-35dB",
    min_silence_sec: float = 0.45,
) -> List[SilenceInterval]:
    """Run ffmpeg silencedetect and parse all (start, end, duration) intervals."""
    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-i",
        str(audio_path),
        "-af",
        f"silencedetect=noise={noise_db}:d={min_silence_sec}",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    intervals: List[SilenceInterval] = []
    cur_start: Optional[float] = None
    for line in res.stderr.splitlines():
        ms = re.search(r"silence_start:\s*([0-9.]+)", line)
        if ms:
            cur_start = float(ms.group(1))
            continue
        me = re.search(r"silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)", line)
        if me:
            end_v = float(me.group(1))
            dur_v = float(me.group(2))
            start_v = cur_start if cur_start is not None else max(0.0, end_v - dur_v)
            intervals.append(SilenceInterval(start=start_v, end=end_v, duration=dur_v))
            cur_start = None
    return intervals


def validate_clip_spans(spans: List[Tuple[float, float]], batch: List[AudioJob]) -> Tuple[bool, str]:
    """
    Ensure every split clip has realistic speech duration relative to its text so we never
    accidentally split mid-sentence or shift audio onto the wrong lesson.
    """
    if len(spans) != len(batch):
        return False, f"count mismatch ({len(spans)} != {len(batch)})"

    speech_durs = [max(0.0, end - start) for start, end in spans]
    for i, (dur, job) in enumerate(zip(speech_durs, batch)):
        tlen = len(clean_text_for_tts(job.text))
        if job.is_short_word:
            min_expected = 0.28
        else:
            # Clear Arabic primary-school reading is ~10-20 chars/sec; 0.018 s/char is a safe lower floor
            min_expected = max(1.2, min(8.0, tlen * 0.018))
        if dur < min_expected:
            return False, f"clip #{i + 1} ({job.rel_audio_path}) too short ({dur:.2f}s < {min_expected:.2f}s)"

    # Relative ratio guard for multi-sentence lessons: catch merged+fragmented splits
    if not batch[0].is_short_word:
        char_counts = [max(20, len(clean_text_for_tts(j.text))) for j in batch]
        total_chars = sum(char_counts)
        total_audio = sum(speech_durs)
        if total_audio <= 0:
            return False, "zero total audio duration"
        for i, (dur, ccnt, job) in enumerate(zip(speech_durs, char_counts, batch)):
            expected_share = total_audio * (ccnt / total_chars)
            if dur < expected_share * 0.30 or dur > expected_share * 3.2:
                return (
                    False,
                    f"clip #{i + 1} ({job.rel_audio_path}) duration {dur:.1f}s far from expected ~{expected_share:.1f}s",
                )

    return True, "ok"


def detect_clean_batch_segments(
    ffmpeg_bin: str,
    audio_path: Path,
    batch: List[AudioJob],
) -> Tuple[Optional[List[Tuple[float, float]]], str]:
    """
    Find exact clean silence boundaries separating `len(batch)` clips.
    Returns `(spans, reason)` where `spans` is None if exact safe splitting cannot be guaranteed.
    """
    total_dur = get_audio_duration(ffmpeg_bin, audio_path)
    if total_dur <= 0.5:
        return None, f"invalid audio duration ({total_dur:.2f}s)"

    need_seps = len(batch) - 1
    if need_seps == 0:
        return [(0.0, total_dur)], "single"

    raw_silences = detect_silences(ffmpeg_bin, audio_path, noise_db="-35dB", min_silence_sec=0.45)
    # Ignore leading and trailing silences near file edges
    internal = [
        s for s in raw_silences
        if s.start > 0.25 and s.end < (total_dur - 0.25)
    ]

    if len(internal) < need_seps:
        return None, f"too few internal silences ({len(internal)} < {need_seps})"

    # Try descending minimum pause thresholds to isolate the intentional 2s pauses cleanly
    candidate_thresholds = [1.65, 1.45, 1.30, 1.15, 1.00, 0.88, 0.75]
    last_validation_reason = f"no threshold gave exact {need_seps} separators (internal={len(internal)})"

    for thresh in candidate_thresholds:
        seps = [s for s in internal if s.duration >= thresh]
        if len(seps) != need_seps:
            continue

        non_seps = [s for s in internal if s.duration < thresh]
        min_sep = min(s.duration for s in seps)
        max_non_sep = max((s.duration for s in non_seps), default=0.0)

        # Ensure chosen separators are distinctly longer than normal speech breaths
        if max_non_sep > 0 and min_sep < max_non_sep * 1.18 and min_sep < 1.25:
            last_validation_reason = (
                f"ambiguous pause gap at thresh={thresh:.2f}s (min_sep={min_sep:.2f}s vs max_inner={max_non_sep:.2f}s)"
            )
            continue

        # Construct crisp clip spans with 0.15s natural breathing margin around each detected silence
        spans: List[Tuple[float, float]] = []
        for i in range(len(batch)):
            c_start = 0.0 if i == 0 else max(0.0, seps[i - 1].end - 0.15)
            c_end = total_dur if i == len(batch) - 1 else min(total_dur, seps[i].start + 0.15)
            spans.append((c_start, c_end))
        ok, vreason = validate_clip_spans(spans, batch)
        if ok:
            return spans, f"ok (thresh>={thresh:.2f}s, min_sep={min_sep:.2f}s)"
        last_validation_reason = f"thresh={thresh:.2f}s failed validation: {vreason}"

    return None, last_validation_reason


def transcode_to_64k_mono_mp3(
    ffmpeg_bin: str,
    src_audio: Path,
    dst_mp3: Path,
    *,
    start_sec: Optional[float] = None,
    end_sec: Optional[float] = None,
    trim_edges: bool = False,
) -> None:
    """Transcode full or sliced Gemini TTS audio cleanly to 64kbps mono 24kHz MP3."""
    dst_mp3.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
    ]
    if start_sec is not None:
        cmd += ["-ss", f"{max(0.0, start_sec):.3f}"]
    if end_sec is not None:
        cmd += ["-to", f"{end_sec:.3f}"]
    cmd += ["-i", str(src_audio)]

    af = "loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.15"
    cmd += [
        "-af",
        af,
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
    if not dst_mp3.exists() or dst_mp3.stat().st_size < 1024:
        raise RuntimeError(f"Encoded MP3 unexpectedly small ({dst_mp3.stat().st_size if dst_mp3.exists() else 0} bytes)")


def parse_retry_delay_seconds(err_text: str) -> Optional[float]:
    m = re.search(r"retry(?:\s+in|\s+after|Delay[\"']?\s*[:=]\s*[\"']?)?\s*(\d+(?:\.\d+)?)\s*s", err_text, re.I)
    if m:
        return min(90.0, max(5.0, float(m.group(1)) + 2.0))
    return None


def classify_api_error(err_text: str) -> Tuple[str, str]:
    """
    Classify API error into:
    - ("prompt_tts", short_reason)      # Model tried to reply as text -> prompt issue, NOT a key error!
    - ("daily_quota", short_reason)
    - ("rpm_limit", short_reason)
    - ("auth_or_model", short_reason)   # 400 / 401 / 403 / 404 -> try alt backend or rotate key
    - ("transient", short_reason)       # 500 / 503 / timeout
    """
    up = err_text.upper()
    short = err_text.replace("\n", " ").strip()[:220]

    if any(
        m in up
        for m in (
            "TRIED TO GENERATE TEXT",
            "ONLY BE USED FOR TTS",
            "NO INLINE AUDIO DATA",
        )
    ):
        return "prompt_tts", short

    is_429 = any(k in up for k in ("429", "RESOURCE_EXHAUSTED", "QUOTA"))
    if is_429:
        is_daily = any(
            m in up
            for m in (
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
        if is_daily:
            return "daily_quota", short
        return "rpm_limit", short

    if any(
        k in up
        for k in (
            "401",
            "403",
            "404",
            "400",
            "PERMISSION_DENIED",
            "UNAUTHENTICATED",
            "NOT_FOUND",
            "API_KEY_INVALID",
            "INVALID_ARGUMENT",
            "SERVICE_DISABLED",
        )
    ):
        return "auth_or_model", short

    return "transient", short


class KeyPool:
    """
    Manages multi-key rotation across AQ. and AIza keys.
    - For `AIza` keys: initializes `genai.Client(api_key=k, http_options={"api_version": "v1beta"})`.
    - For `AQ.` keys: tries `gemini-v1beta` (`generativelanguage.googleapis.com` v1beta) AND
      `vertexai-express` (`genai.Client(vertexai=True, api_key=k)`), pinning whichever backend
      succeeds and rotating immediately to the next key on 401/403/404/429/Quota Exceeded.
    """

    def __init__(self, slots: List[KeySlot], *, min_delay_per_key: float = 6.5):
        self.slots = slots
        self.min_delay_per_key = min_delay_per_key
        self.cursor = 0

    def _candidate_backends(self, slot: KeySlot) -> List[str]:
        if slot.active_backend:
            return [] if slot.active_backend in slot.failed_backends else [slot.active_backend]
        if slot.key_prefix == "AQ.":
            # Try Gemini Developer API v1beta first (proven working for AI Studio AQ. keys),
            # then fall back to Vertex AI Express Mode (vertexai=True) if rejected.
            candidates = ["gemini-v1beta", "vertexai-express"]
        else:
            candidates = ["gemini-v1beta"]
        return [b for b in candidates if b not in slot.failed_backends]

    def _get_client(self, slot: KeySlot, backend: str):
        if backend not in slot.clients:
            if backend == "vertexai-express":
                slot.clients[backend] = genai.Client(vertexai=True, api_key=slot.api_key)
            else:
                slot.clients[backend] = genai.Client(
                    api_key=slot.api_key,
                    http_options={"api_version": "v1beta"},
                )
        return slot.clients[backend]

    def _pick_next_slot(self) -> KeySlot:
        live = [s for s in self.slots if not s.exhausted and self._candidate_backends(s)]
        if not live:
            summary = "; ".join(f"{s.label}: {s.exhausted_reason or 'rejected'}" for s in self.slots)
            raise AllKeysExhaustedError(f"All {len(self.slots)} API keys exhausted/rejected. Details: {summary}")

        now = time.time()
        # Round-robin pick a slot that is not currently in RPM cooldown
        for offset in range(len(self.slots)):
            idx = (self.cursor + offset) % len(self.slots)
            slot = self.slots[idx]
            if slot.exhausted or not self._candidate_backends(slot):
                continue
            if slot.cooldown_until <= now:
                self.cursor = (idx + 1) % len(self.slots)
                return slot

        # Every live slot is on temporary RPM cooldown; wait for the earliest one
        soonest = min(live, key=lambda s: s.cooldown_until)
        wait_s = max(1.0, soonest.cooldown_until - now)
        print(f"  [POOL WAIT] All {len(live)} active keys on RPM cooldown; sleeping {wait_s:.1f}s...", flush=True)
        time.sleep(wait_s)
        self.cursor = (soonest.index) % len(self.slots)
        return soonest

    def generate_audio(self, prompt: str, *, model: str, voice: str, context_label: str) -> Tuple[bytes, str, KeySlot]:
        """Generate audio using the key pool, rotating cleanly across keys/backends on errors."""
        transient_attempts = 0
        max_transient = 5

        while True:
            slot = self._pick_next_slot()
            backends = self._candidate_backends(slot)

            # Respect per-key pacing so no single key bursts RPM
            if slot.last_call_ts > 0 and self.min_delay_per_key > 0:
                since = time.time() - slot.last_call_ts
                if since < self.min_delay_per_key:
                    time.sleep(self.min_delay_per_key - since)

            for backend in list(backends):
                slot.last_call_ts = time.time()
                try:
                    client = self._get_client(slot, backend)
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
                    raw_bytes, mime_type = extract_audio_from_response(response)
                    if len(raw_bytes) < 200:
                        raise RuntimeError(f"Audio payload unexpectedly small ({len(raw_bytes)} bytes)")

                    if slot.active_backend is None:
                        slot.active_backend = backend
                        print(f"  [KEY OK] {slot.label} accepted via {backend} (model={model})", flush=True)
                    slot.success_count += 1
                    return raw_bytes, mime_type, slot

                except Exception as exc:
                    err_str = str(exc)
                    kind, short = classify_api_error(err_str)
                    slot.error_count += 1

                    if kind == "prompt_tts":
                        # Reaching the TTS model's prompt validator proves the key & backend ARE valid!
                        if slot.active_backend is None:
                            slot.active_backend = backend
                            print(f"  [KEY OK] {slot.label} authenticated via {backend} (model={model})", flush=True)
                        print(
                            f"  [PROMPT RETRY] {context_label} triggered TTS text-reply guard on {slot.label} (key stays healthy).",
                            flush=True,
                        )
                        raise TtsPromptError(short) from exc

                    if kind == "daily_quota":
                        slot.exhausted = True
                        slot.exhausted_reason = f"{backend}: daily quota exceeded ({short[:110]})"
                        print(
                            f"  [KEY QUOTA] {slot.label} ({backend}) hit daily quota -> rotating immediately...",
                            flush=True,
                        )
                        break

                    if kind == "rpm_limit":
                        wait_s = parse_retry_delay_seconds(err_str) or 25.0
                        slot.cooldown_until = time.time() + wait_s
                        print(
                            f"  [KEY RPM 429] {slot.label} ({backend}) rate-limited -> cooldown {wait_s:.0f}s & rotating...",
                            flush=True,
                        )
                        break

                    if kind == "auth_or_model":
                        slot.failed_backends.add(backend)
                        slot.exhausted_reason = f"{backend}: {short[:130]}"
                        print(
                            f"  [KEY REJECT] {slot.label} failed on {backend}: {short[:150]}",
                            flush=True,
                        )
                        if not self._candidate_backends(slot):
                            slot.exhausted = True
                            print(
                                f"  [KEY ROTATE] {slot.label} exhausted all backends -> rotating to next key...",
                                flush=True,
                            )
                        # Continue inner loop to try alternate backend (e.g. vertexai=True) if available
                        continue

                    # Transient 500/503/network error
                    transient_attempts += 1
                    backoff = min(45.0, 4.0 * (2 ** (transient_attempts - 1)))
                    print(
                        f"  [TRANSIENT {transient_attempts}/{max_transient}] {context_label} on {slot.label}: "
                        f"{short[:120]} -> sleeping {backoff:.1f}s...",
                        flush=True,
                    )
                    if transient_attempts >= max_transient:
                        raise RuntimeError(f"Transient failure after {max_transient} retries: {short}") from exc
                    time.sleep(backoff)
                    break

    def diagnostics(self) -> List[dict]:
        rows = []
        for s in self.slots:
            rows.append(
                {
                    "key": s.label,
                    "type": s.key_prefix,
                    "active_backend": s.active_backend,
                    "failed_backends": sorted(s.failed_backends),
                    "success_calls": s.success_count,
                    "error_calls": s.error_count,
                    "exhausted": s.exhausted,
                    "reason": s.exhausted_reason,
                }
            )
        return rows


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


def is_job_already_upgraded(output_dir: Path, job: AudioJob, tracker: Dict[str, dict]) -> bool:
    rel_key = f"audio/{job.rel_audio_path}"
    dst_path = output_dir / job.rel_audio_path
    return dst_path.exists() and dst_path.stat().st_size > 1024 and rel_key in tracker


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


def synthesize_batch_recursive(
    pool: KeyPool,
    batch: List[AudioJob],
    *,
    model: str,
    voice: str,
    ffmpeg_bin: str,
    output_dir: Path,
    mirror_dir: Optional[Path],
    stats: dict,
) -> List[dict]:
    """
    Synthesizes a batch of 1..8 jobs.
    - For len(batch) > 1: requests 1 combined Gemini TTS clip with 2-second pauses and runs
      `ffmpeg silencedetect`. If exact split count & duration checks pass, exports all clips.
      If ambiguous, discards the combined audio and safely falls back to sub-batches (2-3)
      and ultimately single calls (1) so NO lesson ever receives misaligned audio.
    """
    label = f"batch({len(batch)}: {batch[0].rel_audio_path}..{batch[-1].rel_audio_path})"
    prompt = build_batch_tts_prompt(batch, strict_verbatim=False)

    try:
        raw_bytes, mime_type, used_slot = pool.generate_audio(
            prompt,
            model=model,
            voice=voice,
            context_label=label,
        )
    except AllKeysExhaustedError:
        raise
    except TtsPromptError as perr:
        if len(batch) > 1:
            print(f"  [BATCH PROMPT -> SPLIT] {label} triggered TTS text-reply guard; splitting into smaller chunks...", flush=True)
            stats["batch_fallbacks"] += 1
            return _fallback_split_batch(pool, batch, model=model, voice=voice, ffmpeg_bin=ffmpeg_bin, output_dir=output_dir, mirror_dir=mirror_dir, stats=stats)
        # Single lesson: retry with strict verbatim quoted framing, then plain text only
        raw_bytes = None
        mime_type = ""
        used_slot = None
        last_perr = str(perr)
        for retry_prompt in (
            build_tts_prompt(batch[0], strict_verbatim=True),
            clean_text_for_tts(batch[0].text),
        ):
            try:
                raw_bytes, mime_type, used_slot = pool.generate_audio(
                    retry_prompt,
                    model=model,
                    voice=voice,
                    context_label=f"{label}:verbatim",
                )
                break
            except AllKeysExhaustedError:
                raise
            except TtsPromptError as e2:
                last_perr = str(e2)
                continue
        if raw_bytes is None:
            return [
                {
                    "path": f"audio/{batch[0].rel_audio_path}",
                    "source": batch[0].source,
                    "status": "failed",
                    "error": last_perr,
                }
            ]
    except Exception as exc:
        if len(batch) > 1:
            print(f"  [BATCH ERROR -> SPLIT] {label} failed ({exc}); retrying smaller chunks...", flush=True)
            stats["batch_fallbacks"] += 1
            return _fallback_split_batch(pool, batch, model=model, voice=voice, ffmpeg_bin=ffmpeg_bin, output_dir=output_dir, mirror_dir=mirror_dir, stats=stats)
        return [
            {
                "path": f"audio/{batch[0].rel_audio_path}",
                "source": batch[0].source,
                "status": "failed",
                "error": str(exc),
            }
        ]

    # Single-file atomic export with minimum duration/size sanity guard
    if len(batch) == 1:
        job = batch[0]
        dst_path = output_dir / job.rel_audio_path
        min_bytes = 1500 if job.is_short_word else max(12000, min(60000, len(clean_text_for_tts(job.text)) * 150))
        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                tdp = Path(tmpdir)
                in_path = write_input_audio(raw_bytes, mime_type, tdp)
                tmp_mp3 = tdp / "single.mp3"
                transcode_to_64k_mono_mp3(ffmpeg_bin, in_path, tmp_mp3, trim_edges=False)
                out_size = tmp_mp3.stat().st_size
                if out_size < min_bytes:
                    raise RuntimeError(
                        f"Generated clip too short/truncated ({out_size} bytes < min {min_bytes} bytes)"
                    )
                dst_path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(tmp_mp3, dst_path)
            if mirror_dir is not None:
                mirror_dst = mirror_dir / job.rel_audio_path
                mirror_dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(dst_path, mirror_dst)
            stats["single_success"] += 1
            return [
                {
                    "path": f"audio/{job.rel_audio_path}",
                    "source": job.source,
                    "lang": job.lang,
                    "model": model,
                    "voice": voice,
                    "key": used_slot.label,
                    "backend": used_slot.active_backend,
                    "batch_size": 1,
                    "status": "generated",
                    "bytes": dst_path.stat().st_size,
                }
            ]
        except Exception as exc:
            return [
                {
                    "path": f"audio/{job.rel_audio_path}",
                    "source": job.source,
                    "status": "failed",
                    "error": str(exc),
                }
            ]

    # Multi-item batch: detect silences & verify exact clip count before exporting
    with tempfile.TemporaryDirectory() as tmpdir:
        tdp = Path(tmpdir)
        in_path = write_input_audio(raw_bytes, mime_type, tdp, name="batch")
        spans, reason = detect_clean_batch_segments(ffmpeg_bin, in_path, batch)

        if spans is None or len(spans) != len(batch):
            print(
                f"  [BATCH FALLBACK] {label}: {reason}. Discarding combined audio & retrying smaller chunks...",
                flush=True,
            )
            stats["batch_fallbacks"] += 1
            # Discard temp audio and recursively fall back to smaller chunks (2-3 -> 1)
            return _fallback_split_batch(
                pool,
                batch,
                model=model,
                voice=voice,
                ffmpeg_bin=ffmpeg_bin,
                output_dir=output_dir,
                mirror_dir=mirror_dir,
                stats=stats,
            )

        # Stage all encoded clips in tmpdir first so the batch commits atomically (all-or-nothing)
        staged_outputs: List[Tuple[AudioJob, Path]] = []
        try:
            for idx, (job, (start_s, end_s)) in enumerate(zip(batch, spans)):
                tmp_mp3 = tdp / f"clip_{idx:02d}.mp3"
                transcode_to_64k_mono_mp3(
                    ffmpeg_bin,
                    in_path,
                    tmp_mp3,
                    start_sec=start_s,
                    end_sec=end_s,
                    trim_edges=True,
                )
                staged_outputs.append((job, tmp_mp3))
        except Exception as exc:
            print(
                f"  [BATCH ENCODE FALLBACK] {label}: {exc}. Retrying smaller chunks...",
                flush=True,
            )
            stats["batch_fallbacks"] += 1
            return _fallback_split_batch(
                pool,
                batch,
                model=model,
                voice=voice,
                ffmpeg_bin=ffmpeg_bin,
                output_dir=output_dir,
                mirror_dir=mirror_dir,
                stats=stats,
            )

        # Commit all verified clips to final paths
        out_results: List[dict] = []
        for job, tmp_mp3 in staged_outputs:
            dst_path = output_dir / job.rel_audio_path
            dst_path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(tmp_mp3, dst_path)
            if mirror_dir is not None:
                mirror_dst = mirror_dir / job.rel_audio_path
                mirror_dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(dst_path, mirror_dst)
            out_results.append(
                {
                    "path": f"audio/{job.rel_audio_path}",
                    "source": job.source,
                    "lang": job.lang,
                    "model": model,
                    "voice": voice,
                    "key": used_slot.label,
                    "backend": used_slot.active_backend,
                    "batch_size": len(batch),
                    "split_info": reason,
                    "status": "generated",
                    "bytes": dst_path.stat().st_size,
                }
            )

        stats["batch_success"] += 1
        stats["batch_files_saved"] += len(batch)
        print(
            f"  [BATCH OK] Split {len(batch)}/{len(batch)} clips cleanly ({reason}) via {used_slot.label}",
            flush=True,
        )
        return out_results


def _fallback_split_batch(
    pool: KeyPool,
    batch: List[AudioJob],
    *,
    model: str,
    voice: str,
    ffmpeg_bin: str,
    output_dir: Path,
    mirror_dir: Optional[Path],
    stats: dict,
) -> List[dict]:
    """Safely step down batch size: 6-8 -> 2-3 -> 1."""
    if len(batch) > 3:
        chunk_size = 3 if len(batch) >= 6 else 2
        sub_batches = [batch[i : i + chunk_size] for i in range(0, len(batch), chunk_size)]
    else:
        sub_batches = [[j] for j in batch]

    combined: List[dict] = []
    for sub in sub_batches:
        combined.extend(
            synthesize_batch_recursive(
                pool,
                sub,
                model=model,
                voice=voice,
                ffmpeg_bin=ffmpeg_bin,
                output_dir=output_dir,
                mirror_dir=mirror_dir,
                stats=stats,
            )
        )
    return combined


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
            f"batch_size={args.batch_size}, word_batch_size={args.word_batch_size}, "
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

    pending_jobs = [
        j for j in jobs
        if not (args.skip_existing and is_job_already_upgraded(output_dir, j, tracker))
    ]
    already_done_count = len(jobs) - len(pending_jobs)
    eff_batch_size = 1 if args.test_mode else args.batch_size
    eff_word_batch = 1 if args.test_mode else args.word_batch_size
    batches = build_batches(
        pending_jobs,
        batch_size=eff_batch_size,
        word_batch_size=eff_word_batch,
        max_batch_chars=args.max_batch_chars,
    )

    if args.dry_run:
        print(
            f"[DRY RUN] Total mapped: {total_found} | Selected: {len(jobs)} | "
            f"Already upgraded: {already_done_count} | Pending: {len(pending_jobs)} | "
            f"Planned batches: {len(batches)}"
        )
        for idx, b in enumerate(batches[:5], start=1):
            chars = sum(len(clean_text_for_tts(j.text)) for j in b)
            print(
                f"  Batch #{idx} ({len(b)} items, {chars} chars, lang={b[0].lang}): "
                f"{b[0].rel_audio_path} .. {b[-1].rel_audio_path}"
            )
        return 0

    print(
        f"[INFO] Loaded resume tracker: {len(tracker)}/{total_found} files upgraded overall "
        f"({already_done_count} skipped, {len(pending_jobs)} pending -> {len(batches)} planned batches).",
        flush=True,
    )

    # Zero-API-call early exit once all target files are complete
    if not pending_jobs:
        print(
            f"[ALL COMPLETE] All {len(jobs)}/{total_found} MP3 files are already upgraded with "
            f"{args.model} ({args.voice}). Exiting immediately with 0 API calls!",
            flush=True,
        )
        _write_report(
            args,
            output_dir=output_dir,
            normalized_filter=normalized_filter,
            stopped_reason="already_complete",
            stop_detail="All mapped audio files are already upgraded. Zero API calls consumed.",
            total_found=total_found,
            selected=len(jobs),
            skipped_count=already_done_count,
            results=[],
            tracker=tracker,
            elapsed=0.0,
            key_diag=[],
            batch_stats={"batch_success": 0, "batch_files_saved": 0, "batch_fallbacks": 0, "single_success": 0},
        )
        return 0

    if genai is None or types is None:
        print("[ERROR] `google-genai` SDK is not installed. Run: pip install google-genai", file=sys.stderr)
        return 1

    key_slots = load_api_key_slots()
    if not key_slots:
        print("[ERROR] Neither GEMINI_API_KEYS nor GEMINI_API_KEY is set.", file=sys.stderr)
        return 1
    print(
        f"[INFO] Loaded {len(key_slots)} unique API key(s): "
        + ", ".join(s.label for s in key_slots),
        flush=True,
    )

    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin:
        print("[ERROR] `ffmpeg` is required to split & convert Gemini TTS audio to 64kbps mono MP3.", file=sys.stderr)
        return 1
    print(f"[INFO] Using ffmpeg: {ffmpeg_bin}", flush=True)

    mirror_dir = None
    pack_audio = REPO_ROOT / "packs-data" / "g3" / "audio"
    if args.mirror_pack and pack_audio.exists() and pack_audio.resolve() != output_dir.resolve():
        mirror_dir = pack_audio
        print(f"[INFO] Mirroring generated MP3s to local pack dir: {mirror_dir}", flush=True)

    pool = KeyPool(key_slots, min_delay_per_key=args.min_delay)
    started = time.time()
    max_runtime_sec = max(0.0, args.max_runtime_minutes * 60.0)
    results: List[dict] = []
    unsaved_generated = 0
    stopped_reason = "completed"
    stop_detail = ""
    batch_stats = {
        "batch_success": 0,
        "batch_files_saved": 0,
        "batch_fallbacks": 0,
        "single_success": 0,
    }

    processed_pending = 0
    for b_idx, batch in enumerate(batches, start=1):
        # Stop cleanly before GitHub Actions hard job timeout
        if not args.test_mode and max_runtime_sec > 0 and (time.time() - started) >= max_runtime_sec:
            stopped_reason = "max_runtime_reached"
            stop_detail = f"Reached safe runtime ceiling ({args.max_runtime_minutes:.0f} min)."
            print(f"\n[TIME STOP] {stop_detail} Saving progress cleanly...", flush=True)
            break

        print(
            f"\n[BATCH {b_idx}/{len(batches)}] Processing {len(batch)} file(s): "
            f"{batch[0].rel_audio_path}" + (f" .. {batch[-1].rel_audio_path}" if len(batch) > 1 else ""),
            flush=True,
        )

        try:
            batch_results = synthesize_batch_recursive(
                pool,
                batch,
                model=args.model,
                voice=args.voice,
                ffmpeg_bin=ffmpeg_bin,
                output_dir=output_dir,
                mirror_dir=mirror_dir,
                stats=batch_stats,
            )
        except AllKeysExhaustedError as qerr:
            stopped_reason = "all_keys_exhausted"
            stop_detail = str(qerr)
            print(
                f"\n[QUOTA STOP] All API keys exhausted/rejected at Batch {b_idx}/{len(batches)}:\n"
                f"  {stop_detail}\n"
                f"  Saving all generated files so nothing is lost!",
                flush=True,
            )
            break

        for res in batch_results:
            processed_pending += 1
            results.append(res)
            rel_key = res["path"]
            if res["status"] == "generated":
                tracker[rel_key] = {
                    "model": args.model,
                    "voice": args.voice,
                    "bytes": res["bytes"],
                    "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                }
                unsaved_generated += 1
            size_kb = round(res.get("bytes", 0) / 1024, 1)
            print(
                f"  [{already_done_count + processed_pending}/{len(jobs)}] "
                f"{res['status'].upper():9s} {rel_key} ({size_kb} KB)",
                flush=True,
            )

        # Persist tracker after every batch so zero completed clips are ever re-generated
        save_upgrade_tracker(tracker_path, tracker)

        # Auto git commit & push checkpoint every ~40-50 newly completed files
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

    # Final checkpoint commit & push for any remaining generated files
    if args.auto_commit and not args.test_mode and unsaved_generated > 0:
        reason_label = (
            "quota-stop"
            if stopped_reason == "all_keys_exhausted"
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
    key_diag = pool.diagnostics()

    print("\n[KEY DIAGNOSTICS]", flush=True)
    for kd in key_diag:
        print(
            f"  - {kd['key']}: backend={kd['active_backend'] or 'NONE'} | "
            f"ok={kd['success_calls']} | err={kd['error_calls']} | "
            f"status={'exhausted' if kd['exhausted'] else 'active'}"
            + (f" | note={kd['reason']}" if kd["reason"] else ""),
            flush=True,
        )

    report = _write_report(
        args,
        output_dir=output_dir,
        normalized_filter=normalized_filter,
        stopped_reason=stopped_reason,
        stop_detail=stop_detail,
        total_found=total_found,
        selected=len(jobs),
        skipped_count=already_done_count,
        results=results,
        tracker=tracker,
        elapsed=elapsed,
        key_diag=key_diag,
        batch_stats=batch_stats,
    )

    print(
        f"\n[SUMMARY] Status={stopped_reason} | Generated={report['generated_this_run']} "
        f"({report['generated_mb']} MB) | Skipped={already_done_count} | "
        f"Failed={report['failed_this_run']} | Overall={len(tracker)}/{total_found} "
        f"(Remaining={report['remaining_overall']}) | "
        f"BatchesOK={batch_stats['batch_success']} Fallbacks={batch_stats['batch_fallbacks']} | Time={elapsed}s",
        flush=True,
    )

    if stopped_reason in ("all_keys_exhausted", "max_runtime_reached"):
        return 0

    if report["failed_this_run"] > 0:
        print("[FAILED FILES]:", file=sys.stderr)
        for f in [r for r in results if r["status"] == "failed"][:20]:
            print(f"  - {f['path']}: {f.get('error')}", file=sys.stderr)
        return 1
    return 0


def _write_report(
    args: argparse.Namespace,
    *,
    output_dir: Path,
    normalized_filter: str,
    stopped_reason: str,
    stop_detail: str,
    total_found: int,
    selected: int,
    skipped_count: int,
    results: List[dict],
    tracker: Dict[str, dict],
    elapsed: float,
    key_diag: List[dict],
    batch_stats: dict,
) -> dict:
    generated = [r for r in results if r["status"] == "generated"]
    failed = [r for r in results if r["status"] == "failed"]
    total_mb = round(sum(r.get("bytes", 0) for r in generated) / (1024 * 1024), 2)
    remaining = max(0, total_found - len(tracker))

    report = {
        "engine": "google-genai-gemini-tts-multikey-batch",
        "model": args.model,
        "voice": args.voice,
        "test_mode": args.test_mode,
        "subject_filter": normalized_filter,
        "stopped_reason": stopped_reason,
        "stop_detail": stop_detail,
        "total_mapped": total_found,
        "selected": selected,
        "generated_this_run": len(generated),
        "skipped_this_run": skipped_count,
        "failed_this_run": len(failed),
        "total_upgraded_overall": len(tracker),
        "remaining_overall": remaining,
        "generated_mb": total_mb,
        "elapsed_seconds": elapsed,
        "batch_stats": batch_stats,
        "key_diagnostics": key_diag,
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
    print(f"[REPORT] Saved -> {report_path}", flush=True)
    return report


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Regenerate curriculum MP3 files with Google Gemini Native TTS (Multi-Key + Batching)."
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
        help="Gemini prebuilt voice name (default: Aoede).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=int(os.environ.get("BATCH_SIZE", "6")),
        help="Number of lessons per Gemini TTS request before silence splitting (default: 6; recommended 6-8).",
    )
    parser.add_argument(
        "--word-batch-size",
        type=int,
        default=int(os.environ.get("WORD_BATCH_SIZE", "8")),
        help="Number of short vocabulary words per Gemini TTS request (default: 8).",
    )
    parser.add_argument(
        "--max-batch-chars",
        type=int,
        default=int(os.environ.get("MAX_BATCH_CHARS", "3400")),
        help="Max combined characters per batched request (default: 3400).",
    )
    parser.add_argument(
        "--min-delay",
        type=float,
        default=float(os.environ.get("MIN_DELAY_SEC", "6.5")),
        help="Minimum delay in seconds between calls per individual API key (default: 6.5).",
    )
    parser.add_argument(
        "--subject-filter",
        default=os.environ.get("SUBJECT_FILTER", ""),
        help="Filter by audio subfolder (empty or 'all' for all 1,267 files).",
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
        default=int(os.environ.get("CHECKPOINT_EVERY", "45")),
        help="Auto-commit & push every N newly generated files when --auto-commit is active (default: 45).",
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
        help="Gracefully stop and commit progress after N minutes (default: 320).",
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
        help="Verify all mapped MP3 filenames and planned batches without calling Gemini API.",
    )
    return parser.parse_args()


if __name__ == "__main__":
    sys.exit(run_batch(parse_args()))
