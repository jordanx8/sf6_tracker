"""Resolution of the per-user data directory.

All user data (match store, backups, login session, settings, logs) lives in
``%LOCALAPPDATA%/sf6_tracker`` - never in the program folder or the repo.
Set ``SF6_TRACKER_DATA_DIR`` to override (used by tests and development).
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ENV_OVERRIDE = "SF6_TRACKER_DATA_DIR"
APP_DIR_NAME = "sf6_tracker"


@dataclass(frozen=True)
class DataPaths:
    root: Path

    @property
    def db(self) -> Path:
        return self.root / "tracker.db"

    @property
    def backups(self) -> Path:
        return self.root / "backups"

    @property
    def logs(self) -> Path:
        return self.root / "logs"

    @property
    def browser_profile(self) -> Path:
        return self.root / "browser-profile"

    @property
    def settings(self) -> Path:
        return self.root / "settings.json"

    def ensure(self) -> "DataPaths":
        for d in (self.root, self.backups, self.logs, self.browser_profile):
            d.mkdir(parents=True, exist_ok=True)
        return self


def default_root() -> Path:
    override = os.environ.get(ENV_OVERRIDE)
    if override:
        return Path(override)
    base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(base) / APP_DIR_NAME


def get_paths(root: Path | None = None) -> DataPaths:
    return DataPaths(Path(root) if root else default_root()).ensure()


def default_lpp6_dir() -> Path | None:
    """The LPP6 install on the user's Desktop, if present."""
    candidates = []
    profile = Path(os.environ.get("USERPROFILE") or Path.home())
    candidates.append(profile / "OneDrive" / "Desktop" / "lpp6")
    candidates.append(profile / "Desktop" / "lpp6")
    for c in candidates:
        if (c / "user").is_dir():
            return c
    return None
