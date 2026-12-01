"""Stamp the app version from a release tag.

    python scripts/set_version.py v0.2.0

Rewrites __version__ in backend/sf6_tracker/__init__.py (the single version
source; pyproject.toml reads it). Only vMAJOR.MINOR.PATCH tags are accepted.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

TAG_RE = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")
INIT = Path(__file__).resolve().parents[1] / "backend" / "sf6_tracker" / "__init__.py"


def version_from_tag(tag: str) -> str:
    m = TAG_RE.match(tag.strip())
    if not m:
        raise ValueError(f"Not a release tag (expected vMAJOR.MINOR.PATCH): {tag!r}")
    return ".".join(str(int(x)) for x in m.groups())


def stamp(tag: str, init: Path = INIT) -> str:
    version = version_from_tag(tag)
    text = init.read_text(encoding="utf-8")
    new, n = re.subn(r'^__version__ = "[^"]*"$', f'__version__ = "{version}"', text, flags=re.M)
    if n != 1:
        raise ValueError(f"Could not find __version__ in {init}")
    init.write_text(new, encoding="utf-8")
    return version


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("usage: set_version.py vMAJOR.MINOR.PATCH", file=sys.stderr)
        sys.exit(2)
    try:
        print(stamp(sys.argv[1]))
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
