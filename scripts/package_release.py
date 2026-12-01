"""Zip the built app and write its checksum for a GitHub Release.

    python scripts/package_release.py v0.2.0

Expects dist/sf6_tracker from scripts/build.ps1. Produces, in release/:
    sf6_tracker-<tag>-win64.zip   (extracts to sf6_tracker/...)
    SHA256SUMS.txt
Python's zipfile always writes standard forward-slash paths (Windows
PowerShell 5.1's Compress-Archive and .NET Framework write backslashes).
"""

from __future__ import annotations

import hashlib
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TAG_RE = re.compile(r"^v\d+\.\d+\.\d+$")


def package(tag: str, app: Path = ROOT / "dist" / "sf6_tracker", out: Path = ROOT / "release") -> Path:
    if not TAG_RE.match(tag):
        raise ValueError(f"Not a release tag (expected vMAJOR.MINOR.PATCH): {tag!r}")
    if not (app / "sf6_tracker.exe").is_file():
        raise FileNotFoundError(f"Build the app first: {app / 'sf6_tracker.exe'} is missing")
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    zip_path = out / f"sf6_tracker-{tag}-win64.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for f in sorted(app.rglob("*")):
            if f.is_file():
                zf.write(f, (Path(app.name) / f.relative_to(app)).as_posix())
    digest = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    (out / "SHA256SUMS.txt").write_text(f"{digest}  {zip_path.name}\n", encoding="ascii")
    print(f"Packaged {zip_path.name}\nSHA-256  {digest}")
    return zip_path


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("usage: package_release.py vMAJOR.MINOR.PATCH", file=sys.stderr)
        sys.exit(2)
    try:
        package(sys.argv[1])
    except (ValueError, FileNotFoundError) as e:
        print(e, file=sys.stderr)
        sys.exit(1)
