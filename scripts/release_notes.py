"""Write the release notes for a tag from CHANGELOG.md.

    python scripts/release_notes.py v0.3.0 release/NOTES.md

Takes the `## [0.3.0]` section of CHANGELOG.md (up to the next `## [` heading)
and writes it, without the heading, to the output file. The release workflow
publishes that file as the GitHub Release body, which the app shows under
"What's new". Fails if the changelog has no section for the tag, so a release
can't go out without notes.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

CHANGELOG = Path(__file__).resolve().parents[1] / "CHANGELOG.md"
TAG_RE = re.compile(r"^v(\d+\.\d+\.\d+)$")


def notes_for(tag: str, changelog: str) -> str:
    m = TAG_RE.match(tag.strip())
    if not m:
        raise ValueError(f"Not a release tag (expected vMAJOR.MINOR.PATCH): {tag!r}")
    version = re.escape(m.group(1))
    section = re.search(
        rf"^## \[{version}\][^\n]*\n(.*?)(?=^## \[|^\[[^\]]+\]: |\Z)",
        changelog,
        flags=re.S | re.M,
    )
    if not section or not section.group(1).strip():
        raise ValueError(f"CHANGELOG.md has no notes for {tag}")
    return section.group(1).strip() + "\n"


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print(__doc__.strip().splitlines()[2].strip(), file=sys.stderr)
        return 2
    tag, out = argv[1], Path(argv[2])
    notes = notes_for(tag, CHANGELOG.read_text(encoding="utf-8"))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(notes, encoding="utf-8")
    print(f"wrote {out} ({len(notes.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
