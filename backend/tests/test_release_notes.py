import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("release_notes", ROOT / "scripts" / "release_notes.py")
release_notes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release_notes)

SAMPLE = """# Changelog

## [0.3.0] - 2026-12-01

### Added
- Icon.

## [0.2.1] - 2026-12-01

### Fixed
- Crash.

[0.3.0]: https://example.invalid/v0.3.0
"""


def test_takes_only_the_tags_section():
    notes = release_notes.notes_for("v0.3.0", SAMPLE)
    assert notes == "### Added\n- Icon.\n"


def test_last_section_stops_before_link_references():
    notes = release_notes.notes_for("v0.2.1", SAMPLE)
    assert notes == "### Fixed\n- Crash.\n"


def test_missing_version_fails():
    with pytest.raises(ValueError, match="no notes"):
        release_notes.notes_for("v9.9.9", SAMPLE)


def test_rejects_non_release_tags():
    with pytest.raises(ValueError):
        release_notes.notes_for("0.3.0", SAMPLE)


def test_real_changelog_covers_every_tagged_release():
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    for tag in ("v0.2.0", "v0.2.1", "v0.3.0"):
        assert release_notes.notes_for(tag, text).strip()
