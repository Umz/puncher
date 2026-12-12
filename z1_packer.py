#!/usr/bin/env python3
"""Extract the latest platform-punch-off*.zip from Downloads, then package this
project into platform-punch-off-dev.zip."""

import os
import sys
import shutil
import tempfile
import zipfile
from pathlib import Path

EXCLUDE_DIRS = {".git", "node_modules", "dist"}


def find_downloads_dir() -> Path:
    home = Path.home()
    candidates = [home / "Downloads", home / "OneDrive" / "Downloads"]
    for d in candidates:
        if d.is_dir():
            return d
    return candidates[0]


def phase1_extract(target_dir: Path) -> None:
    downloads = find_downloads_dir()
    zip_files = sorted(
        downloads.glob("platform-punch-off*.zip"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )

    if not zip_files:
        print("No matching platform-punch-off*.zip found in Downloads.")
        return

    zip_source = zip_files[0]
    print(f"Extracting {zip_source.name} from Downloads...")
    print("-" * 50)

    extract_dir = Path(tempfile.gettempdir()) / "platform-punch-off_extract"
    if extract_dir.exists():
        shutil.rmtree(extract_dir)
    extract_dir.mkdir(parents=True)

    with zipfile.ZipFile(zip_source, "r") as zf:
        zf.extractall(extract_dir)

    extracted = 0
    for root, _dirs, files in os.walk(extract_dir):
        for fname in files:
            src = Path(root) / fname
            rel = src.relative_to(extract_dir)
            dest = target_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            print(f"  [EXTRACT] {rel}")
            extracted += 1

    print("-" * 50)
    print(f"Extracted {extracted} file(s) from {zip_source.name}.")

    zip_source.unlink()
    shutil.rmtree(extract_dir, ignore_errors=True)


def phase2_package(target_dir: Path) -> None:
    print()
    print("Packaging platform-punch-off-dev.zip...")
    print("-" * 50)

    zip_path = target_dir / "platform-punch-off-dev.zip"
    if zip_path.exists():
        zip_path.unlink()

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as archive:
        for root, dirs, files in os.walk(target_dir):
            # Skip excluded directories in-place
            dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]

            for d in dirs:
                dir_path = Path(root) / d
                rel = dir_path.relative_to(target_dir)
                archive.writestr(str(rel) + "/", "")

            for fname in files:
                file_path = Path(root) / fname
                if file_path == zip_path:
                    continue
                rel = file_path.relative_to(target_dir)
                archive.write(file_path, str(rel))

    print()
    print(f"Zip created: {zip_path}")
    print()
    print("Done.")


def main():
    target_dir = Path(__file__).resolve().parent
    phase1_extract(target_dir)
    phase2_package(target_dir)


if __name__ == "__main__":
    main()