#!/usr/bin/env python3
"""
Automated Lesson & Autism Visual Generator.
Fetches 3D Pixar lesson scenes and sensory-friendly pastel Autism cards from
Pollinations Flux (no API key required), converts to 512x512 WebP (quality 75%),
and skips existing files (idempotent).
"""

import argparse
import io
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "scripts" / "lessons_visual_manifest.json"
POLLINATIONS_URL = "https://image.pollinations.ai/prompt/{prompt}?width=512&height=512&nologo=true&model=flux"


def fetch_and_save_webp(prompt: str, output_path: Path, retries: int = 3) -> bool:
    encoded = urllib.parse.quote(prompt, safe="")
    url = POLLINATIONS_URL.format(prompt=encoded)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = output_path.with_suffix(".webp.tmp")

    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "MadrasatSmartSchool-VisualPipeline/1.0"},
            )
            with urllib.request.urlopen(req, timeout=90) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}")
                raw = resp.read()

            with Image.open(io.BytesIO(raw)) as im:
                im = im.convert("RGB")
                if im.size != (512, 512):
                    im = im.resize((512, 512), Image.Resampling.LANCZOS)
                im.save(tmp_path, "WEBP", quality=75, method=6)

            if tmp_path.exists() and tmp_path.stat().st_size > 1024:
                tmp_path.replace(output_path)
                return True
            tmp_path.unlink(missing_ok=True)
            raise RuntimeError("Generated WebP file is empty or invalid")

        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, RuntimeError, OSError) as exc:
            tmp_path.unlink(missing_ok=True)
            wait_sec = 4 * (2 ** (attempt - 1))
            print(f"  [Attempt {attempt}/{retries}] Failed ({exc}); retrying in {wait_sec}s...")
            if attempt < retries:
                time.sleep(wait_sec)

    return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate lesson & autism WebP visuals.")
    parser.add_argument("--limit", type=int, default=20, help="Max new images to generate per run (default: 20)")
    parser.add_argument("--delay", type=float, default=2.0, help="Delay in seconds between requests")
    args = parser.parse_args()

    if not MANIFEST_PATH.exists():
        print(f"Manifest not found: {MANIFEST_PATH}")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    suffixes = manifest.get("style_suffixes", {})
    lesson_suffix = suffixes.get("lesson", "3D Pixar animation style, warm lighting, vibrant colors, child-friendly, NO text, NO letters, NO watermarks")
    autism_suffix = suffixes.get("autism", "calm pastel sensory-friendly 3D illustration, soft uncluttered cream background, NO text, NO letters, NO watermarks")

    tasks = []
    for item in manifest.get("lessons", []):
        tasks.append((item["id"], item["output"], f"{item['prompt']}, {lesson_suffix}"))
    for item in manifest.get("autism_cards", []):
        tasks.append((item["id"], item["output"], f"{item['prompt']}, {autism_suffix}"))

    pending = [(item_id, ROOT / rel_out, full_prompt) for item_id, rel_out, full_prompt in tasks if not (ROOT / rel_out).exists()]
    print(f"[generate_lesson_images] Total manifest items: {len(tasks)}, pending: {len(pending)}, batch limit: {args.limit}")

    if not pending:
        print("[generate_lesson_images] All manifest visuals already exist. Nothing to do.")
        return 0

    generated = 0
    for item_id, out_path, full_prompt in pending[: args.limit]:
        print(f"Generating [{item_id}] -> {out_path.relative_to(ROOT)}")
        if fetch_and_save_webp(full_prompt, out_path):
            generated += 1
            print(f"  [OK] Saved {out_path.name} ({out_path.stat().st_size // 1024} KB)")
        else:
            print(f"  [SKIP] Could not generate {item_id} this run.")
        if args.delay > 0:
            time.sleep(args.delay)

    print(f"[generate_lesson_images] Completed batch: {generated}/{min(len(pending), args.limit)} generated.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
