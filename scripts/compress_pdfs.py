#!/usr/bin/env python3
"""
Heavy PDF Compression for the 8 Approved Grade 3 Textbooks.
- Permanently excludes French (french.pdf) and Physical Education (pe.pdf / sport.pdf).
- Uses Ghostscript (/ebook -> 110 DPI, JPEG color/gray images) with automatic fallback
  to /screen (100 DPI) if combined total exceeds 35 MB.
- Atomic replacement of each PDF after verifying non-empty valid output.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CANDIDATE_DIRS = [
    ROOT / "public" / "books",
    ROOT / "packs-data" / "g3" / "books",
]

APPROVED_BOOKS = {
    "arabic.pdf",
    "activity.pdf",
    "math.pdf",
    "math_activity.pdf",
    "science.pdf",
    "islamic.pdf",
    "history_geo.pdf",
    "english.pdf",
    "civic.pdf",
}

EXCLUDED_PATTERNS = ("french", "francais", "fr_", "sport", "eps", "physical", "pe.")
MAX_TOTAL_MB = 35.0
MAX_PER_BOOK_MB = 8.0


def find_gs() -> str | None:
    for cmd in ("gs", "gswin64c", "gswin32c"):
        path = shutil.which(cmd)
        if path:
            return path
    return None


def compress_pdf_gs(gs_bin: str, src: Path, dst: Path, preset: str = "/ebook", dpi: int = 110) -> bool:
    cmd = [
        gs_bin,
        "-sDEVICE=pdfwrite",
        "-dCompatibilityLevel=1.4",
        f"-dPDFSETTINGS={preset}",
        "-dNOPAUSE",
        "-dQUIET",
        "-dBATCH",
        "-dDetectDuplicateImages=true",
        "-dCompressFonts=true",
        "-dSubsetFonts=true",
        "-dDownsampleColorImages=true",
        f"-dColorImageResolution={dpi}",
        "-dColorImageDownsampleType=/Bicubic",
        "-dAutoFilterColorImages=false",
        "-dColorImageFilter=/DCTEncode",
        "-dDownsampleGrayImages=true",
        f"-dGrayImageResolution={dpi}",
        "-dGrayImageDownsampleType=/Bicubic",
        "-dAutoFilterGrayImages=false",
        "-dGrayImageFilter=/DCTEncode",
        "-dDownsampleMonoImages=true",
        f"-dMonoImageResolution={max(dpi, 150)}",
        f"-sOutputFile={dst}",
        str(src),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    return res.returncode == 0 and dst.exists() and dst.stat().st_size > 1024


def process_directory(books_dir: Path, gs_bin: str) -> None:
    if not books_dir.exists():
        print(f"[compress_pdfs] Directory not found (skipping): {books_dir}")
        return

    pdfs = sorted(books_dir.glob("*.pdf"))
    if not pdfs:
        print(f"[compress_pdfs] No PDFs found in {books_dir}")
        return

    kept = []
    for pdf in pdfs:
        name_lower = pdf.name.lower()
        if any(pat in name_lower for pat in EXCLUDED_PATTERNS) or name_lower not in APPROVED_BOOKS:
            print(f"[compress_pdfs] Removing excluded/unapproved PDF: {pdf.name}")
            pdf.unlink()
        else:
            kept.append(pdf)

    if not kept:
        print(f"[compress_pdfs] No approved PDFs left in {books_dir}")
        return

    total_before = sum(p.stat().st_size for p in kept)
    print(f"[compress_pdfs] {books_dir}: {len(kept)} approved PDFs, total before = {total_before / 1024 / 1024:.2f} MB")

    for pdf in kept:
        tmp_out = pdf.with_suffix(".pdf.tmp")
        ok = compress_pdf_gs(gs_bin, pdf, tmp_out, preset="/ebook", dpi=110)
        if not ok:
            print(f"  [ERROR] Failed to compress {pdf.name}")
            tmp_out.unlink(missing_ok=True)
            continue

        # If a single book still exceeds MAX_PER_BOOK_MB, re-run at /screen 100 DPI
        if tmp_out.stat().st_size > MAX_PER_BOOK_MB * 1024 * 1024:
            tmp_screen = pdf.with_suffix(".pdf.screen.tmp")
            if compress_pdf_gs(gs_bin, pdf, tmp_screen, preset="/screen", dpi=100):
                if tmp_screen.stat().st_size < tmp_out.stat().st_size:
                    tmp_out.unlink(missing_ok=True)
                    tmp_out = tmp_screen
                else:
                    tmp_screen.unlink(missing_ok=True)

        old_mb = pdf.stat().st_size / 1024 / 1024
        new_mb = tmp_out.stat().st_size / 1024 / 1024
        if new_mb < old_mb:
            tmp_out.replace(pdf)
            print(f"  [OK] {pdf.name}: {old_mb:.2f} MB -> {new_mb:.2f} MB")
        else:
            tmp_out.unlink(missing_ok=True)
            print(f"  [KEEP] {pdf.name}: already optimal ({old_mb:.2f} MB)")

    total_after = sum(p.stat().st_size for p in kept) / 1024 / 1024
    print(f"[compress_pdfs] Total after compression in {books_dir}: {total_after:.2f} MB (target < {MAX_TOTAL_MB:.0f} MB)")
    if total_after > MAX_TOTAL_MB:
        print(f"[compress_pdfs] WARNING: Combined total {total_after:.2f} MB exceeds {MAX_TOTAL_MB} MB!")


def main() -> int:
    gs_bin = find_gs()
    if not gs_bin:
        print("[compress_pdfs] Ghostscript ('gs') not found. Install with: sudo apt-get install -y ghostscript")
        return 1

    any_processed = False
    for d in CANDIDATE_DIRS:
        if d.exists():
            process_directory(d, gs_bin)
            any_processed = True

    if not any_processed:
        print("[compress_pdfs] Neither public/books/ nor packs-data/g3/books/ exists yet.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
