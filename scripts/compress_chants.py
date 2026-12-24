#!/usr/bin/env python3
"""
Chants Audio Compression Pipeline for "مدرسة الإخوة: آدم وعبد الرحمان".
- Scans public/audio/chants/ for .mp3, .wav, and .m4a files.
- Compresses to lightweight 56kbps mono MP3 (48-64kbps target) using ffmpeg.
- Idempotent: skips .mp3 files that are already mono and <= 68kbps.
- Does NOT touch lesson audio in public/audio/arabic, math, islamic, etc.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHANTS_DIR = ROOT / "public" / "audio" / "chants"
SUPPORTED_EXTS = {".mp3", ".wav", ".m4a"}
TARGET_BITRATE = "56k"
MAX_ALREADY_COMPRESSED_BPS = 68000


def probe_audio(ffprobe_bin: str, path: Path) -> tuple[int | None, int | None]:
    """Returns (bit_rate_bps, channels) or (None, None) on failure."""
    try:
        res = subprocess.run(
            [
                ffprobe_bin,
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_streams",
                "-select_streams",
                "a:0",
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            return None, None
        data = json.loads(res.stdout or "{}")
        streams = data.get("streams") or []
        if not streams:
            return None, None
        st = streams[0]
        bps = int(st["bit_rate"]) if st.get("bit_rate") else None
        ch = int(st["channels"]) if st.get("channels") else None
        return bps, ch
    except Exception:
        return None, None


def compress_chant(ffmpeg_bin: str, src: Path, dst: Path) -> bool:
    tmp_out = dst.with_name(f".{dst.stem}.tmp.mp3")
    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(src),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "22050",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        TARGET_BITRATE,
        str(tmp_out),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0 and tmp_out.exists() and tmp_out.stat().st_size > 512:
        tmp_out.replace(dst)
        return True
    tmp_out.unlink(missing_ok=True)
    return False


def main() -> int:
    CHANTS_DIR.mkdir(parents=True, exist_ok=True)

    ffmpeg_bin = shutil.which("ffmpeg")
    ffprobe_bin = shutil.which("ffprobe")
    if not ffmpeg_bin:
        print("[compress_chants] ffmpeg not found. Install with: sudo apt-get install -y ffmpeg")
        return 1

    files = sorted(
        p for p in CHANTS_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS and not p.name.startswith(".")
    )

    if not files:
        print(f"[compress_chants] No audio files found in {CHANTS_DIR} (nothing to compress).")
        return 0

    compressed_count = 0
    skipped_count = 0

    for src in files:
        dst = src.with_suffix(".mp3")

        # Idempotent skip if already a lightweight mono MP3
        if src.suffix.lower() == ".mp3" and ffprobe_bin:
            bps, ch = probe_audio(ffprobe_bin, src)
            if bps is not None and ch == 1 and bps <= MAX_ALREADY_COMPRESSED_BPS:
                print(f"  [SKIP] {src.name} already compressed ({bps // 1000}kbps mono)")
                skipped_count += 1
                continue

        old_kb = src.stat().st_size / 1024
        if compress_chant(ffmpeg_bin, src, dst):
            new_kb = dst.stat().st_size / 1024
            if src != dst and src.exists():
                src.unlink()
            print(f"  [OK] {src.name} -> {dst.name}: {old_kb:.1f} KB -> {new_kb:.1f} KB ({TARGET_BITRATE} mono)")
            compressed_count += 1
        else:
            print(f"  [ERROR] Failed to compress {src.name}")

    print(f"[compress_chants] Done: {compressed_count} compressed, {skipped_count} skipped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
