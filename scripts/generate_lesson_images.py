#!/usr/bin/env python3
"""
Production-Grade 3D Pixar Visual Asset Generator for «مدرسة الإخوة: آدم وعبد الرحمان».

Generates & compresses WebP assets from Pollinations API (model=flux):
  - identity: 512x512 WebP (q=75, <45KB) -> public/assets/identity/
  - chars:    512x512 WebP (q=75, <45KB) -> public/assets/lessons/chars/
  - chants:   512x512 WebP (q=75, <45KB) -> public/assets/chants/
  - bgs:      720x1280 WebP (q=72, ~45KB) -> public/assets/lessons/bgs/
  - autism_cards (optional): 512x512 WebP (q=75) -> public/assets/autism/cards/

Features:
  - Auto-resume (skips existing files > 3 KB)
  - Batch limit via --batch-size (default: 25) to avoid CI timeouts
  - Category filter via --category (all|identity|bgs|chants|chars|autism_cards)
  - 3 retries with exponential backoff + smart delay between requests
  - Strict validation that HTTP response is a real image BEFORE opening with Pillow
  - Atomic write (.webp.tmp -> .webp)
"""

from __future__ import annotations

import argparse
import io
import json
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "scripts" / "lessons_visual_manifest.json"
POLLINATIONS_URL = (
    "https://image.pollinations.ai/prompt/{prompt}"
    "?width={width}&height={height}&nologo=true&model=flux&seed={seed}"
)

MIN_VALID_EXISTING_BYTES = 3 * 1024  # 3 KB skip threshold
DEFAULT_CATEGORIES = ("identity", "bgs", "chants", "chars")
ALL_SUPPORTED_CATEGORIES = ("identity", "bgs", "chants", "chars", "autism_cards")

CATEGORY_SPECS = {
    "identity": {"size": (512, 512), "quality": 75, "max_bytes": 45 * 1024, "style_key": "identity"},
    "chars": {"size": (512, 512), "quality": 75, "max_bytes": 45 * 1024, "style_key": "chars"},
    "chants": {"size": (512, 512), "quality": 75, "max_bytes": 45 * 1024, "style_key": "chants"},
    "bgs": {"size": (720, 1280), "quality": 72, "max_bytes": 55 * 1024, "style_key": "bgs"},
    "autism_cards": {"size": (512, 512), "quality": 75, "max_bytes": 45 * 1024, "style_key": "autism"},
}


def is_valid_image_bytes(raw: bytes, content_type: str = "") -> bool:
    """Verify HTTP payload looks like a real image before decoding with Pillow."""
    if not raw or len(raw) < 1024:
        return False

    ct = (content_type or "").lower()
    if ct and ("text/html" in ct or "application/json" in ct or "text/plain" in ct):
        return False

    # Check common image magic signatures (JPEG, PNG, WebP, GIF)
    is_jpeg = raw.startswith(b"\xff\xd8\xff")
    is_png = raw.startswith(b"\x89PNG\r\n\x1a\n")
    is_webp = len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    is_gif = raw[:6] in (b"GIF87a", b"GIF89a")

    if not (is_jpeg or is_png or is_webp or is_gif):
        return False

    try:
        with Image.open(io.BytesIO(raw)) as probe:
            probe.verify()
        return True
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        return False


def compress_to_webp(
    raw: bytes,
    output_path: Path,
    target_size: tuple[int, int],
    base_quality: int,
    max_bytes: int,
) -> int:
    """Convert raw image bytes to compressed WebP with exact dimensions."""
    tmp_path = output_path.with_suffix(".webp.tmp")
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with Image.open(io.BytesIO(raw)) as im:
        im = im.convert("RGB")
        if im.size != target_size:
            im = ImageOps.fit(
                im,
                target_size,
                method=Image.Resampling.LANCZOS,
                centering=(0.5, 0.5),
            )

        # Save at requested quality; step down gently only if file exceeds target budget
        qualities = [base_quality]
        for q in (base_quality - 5, base_quality - 10, base_quality - 15):
            if q >= 55:
                qualities.append(q)

        saved_size = 0
        for q in qualities:
            im.save(tmp_path, "WEBP", quality=q, method=6, optimize=True)
            saved_size = tmp_path.stat().st_size
            if saved_size <= max_bytes:
                break

    if saved_size < MIN_VALID_EXISTING_BYTES:
        tmp_path.unlink(missing_ok=True)
        raise RuntimeError(f"Generated WebP too small ({saved_size} bytes)")

    tmp_path.replace(output_path)
    return saved_size


def fetch_and_save_webp(
    prompt: str,
    output_path: Path,
    target_size: tuple[int, int],
    quality: int,
    max_bytes: int,
    retries: int = 3,
    seed: int | None = None,
) -> tuple[bool, int]:
    """Fetch a Flux image from Pollinations API, validate it, and save as WebP."""
    encoded = urllib.parse.quote(prompt, safe="")
    width, height = target_size
    req_seed = seed if seed is not None else random.randint(1, 999999)

    for attempt in range(1, retries + 1):
        url = POLLINATIONS_URL.format(
            prompt=encoded,
            width=width,
            height=height,
            seed=req_seed + (attempt - 1),
        )
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "MadrasatSmartSchool-VisualPipeline/2.0",
                    "Accept": "image/webp,image/png,image/jpeg,*/*;q=0.8",
                },
            )
            with urllib.request.urlopen(req, timeout=110) as resp:
                status = getattr(resp, "status", 200)
                if status != 200:
                    raise RuntimeError(f"HTTP {status}")
                content_type = resp.headers.get("Content-Type", "")
                raw = resp.read()

            if not is_valid_image_bytes(raw, content_type):
                raise RuntimeError(
                    f"Invalid image payload (content-type={content_type!r}, bytes={len(raw)})"
                )

            final_size = compress_to_webp(raw, output_path, target_size, quality, max_bytes)
            return True, final_size

        except (
            urllib.error.URLError,
            urllib.error.HTTPError,
            TimeoutError,
            RuntimeError,
            OSError,
            UnidentifiedImageError,
        ) as exc:
            wait_sec = 5 * (2 ** (attempt - 1)) + random.uniform(0.2, 1.2)
            print(f"  [Attempt {attempt}/{retries}] Failed ({exc}); retrying in {wait_sec:.1f}s...")
            if attempt < retries:
                time.sleep(wait_sec)

    return False, 0


def build_tasks(manifest: dict, category: str) -> list[dict]:
    """Collect ordered generation tasks from manifest for the selected category."""
    suffixes = manifest.get("style_suffixes", {})
    selected = DEFAULT_CATEGORIES if category == "all" else (category,)
    tasks: list[dict] = []

    for cat in selected:
        spec = CATEGORY_SPECS[cat]
        items = manifest.get(cat, [])
        for item in items:
            style_key = item.get("style") or spec["style_key"]
            suffix = suffixes.get(
                style_key,
                "3D Pixar animation style, child-friendly, modest Algerian theme, no text, no letters, no watermark",
            )
            full_prompt = f"{item['prompt']}, {suffix}"
            tasks.append(
                {
                    "id": item["id"],
                    "category": cat,
                    "output": ROOT / item["output"],
                    "prompt": full_prompt,
                    "size": spec["size"],
                    "quality": spec["quality"],
                    "max_bytes": spec["max_bytes"],
                }
            )

    return tasks


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate compressed 3D Pixar WebP visuals via Pollinations Flux API."
    )
    parser.add_argument(
        "--category",
        choices=("all", *ALL_SUPPORTED_CATEGORIES),
        default="all",
        help="Asset category to generate (default: all -> identity, bgs, chants, chars)",
    )
    parser.add_argument(
        "--batch-size",
        "--limit",
        dest="batch_size",
        type=int,
        default=25,
        help="Maximum number of new images to generate per run (default: 25)",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=3.0,
        help="Base delay in seconds between API requests (default: 3.0)",
    )
    parser.add_argument(
        "--retries",
        type=int,
        default=3,
        help="Number of retry attempts per image (default: 3)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="List pending items without calling the API",
    )
    args = parser.parse_args()

    if not MANIFEST_PATH.exists():
        print(f"[ERROR] Manifest not found: {MANIFEST_PATH}")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    all_tasks = build_tasks(manifest, args.category)

    pending = [
        t
        for t in all_tasks
        if not (t["output"].exists() and t["output"].stat().st_size > MIN_VALID_EXISTING_BYTES)
    ]

    print(
        f"[generate_lesson_images] category={args.category} | total={len(all_tasks)} | "
        f"skipped={len(all_tasks) - len(pending)} | pending={len(pending)} | batch_size={args.batch_size}"
    )

    if not pending:
        print("[generate_lesson_images] All requested visuals already exist (>3KB). Nothing to do.")
        return 0

    batch = pending[: max(1, args.batch_size)]
    if args.dry_run:
        for idx, t in enumerate(batch, start=1):
            print(f"  [DRY-RUN {idx}/{len(batch)}] ({t['category']}) {t['id']} -> {t['output'].relative_to(ROOT)} {t['size']}")
        return 0

    generated = 0
    failed = 0
    for idx, t in enumerate(batch, start=1):
        rel_out = t["output"].relative_to(ROOT)
        print(f"[{idx}/{len(batch)}] Generating ({t['category']}) {t['id']} -> {rel_out} ({t['size'][0]}x{t['size'][1]})")
        ok, final_bytes = fetch_and_save_webp(
            prompt=t["prompt"],
            output_path=t["output"],
            target_size=t["size"],
            quality=t["quality"],
            max_bytes=t["max_bytes"],
            retries=args.retries,
        )
        if ok:
            generated += 1
            print(f"  [OK] Saved {t['output'].name} ({final_bytes / 1024:.1f} KB)")
        else:
            failed += 1
            print(f"  [WARN] Skipped {t['id']} after {args.retries} failed attempts.")

        if idx < len(batch) and args.delay > 0:
            jitter = random.uniform(0.0, 0.8)
            time.sleep(args.delay + jitter)

    print(
        f"[generate_lesson_images] Batch finished: generated={generated}, failed={failed}, "
        f"remaining={max(0, len(pending) - generated)}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
