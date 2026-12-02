"""User preferences persisted to ``settings.json`` in the data directory."""

from __future__ import annotations

import copy
import json
import os
import threading
from pathlib import Path
from typing import Any

MIN_SYNC_INTERVAL = 30
THEMES = ("system", "night", "day")  # "system" = Match Windows (light/dark app mode)

DEFAULTS: dict[str, Any] = {
    "window": {"width": 1600, "height": 1000, "x": None, "y": None, "maximized": False},
    "monitor": {
        "point_type": "mr",  # "lp" | "mr"
        "show_opponent_name": True,
        "session_start": None,  # unix seconds; None = app launch time
        "battle_type": 1,
    },
    "sync": {"interval_sec": 45},
    "filters": {},  # per-screen saved filters, e.g. {"analytics": {...}, "points": {...}}
    "nav": {"panel_open": True, "last_screen": "monitor"},
    "update": {"check_on_launch": True, "skipped_version": None},
    "ui": {"theme": "system"},
}


def _merge(base: dict, patch: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in patch.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict) and k != "filters":
            out[k] = _merge(out[k], v)
        elif k == "filters" and isinstance(v, dict):
            out[k] = {**out.get(k, {}), **v}
        else:
            out[k] = v
    return out


class Settings:
    def __init__(self, path: Path):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._data = self._load()

    def _load(self) -> dict[str, Any]:
        try:
            stored = json.loads(self.path.read_text(encoding="utf-8"))
            if not isinstance(stored, dict):
                stored = {}
        except (OSError, ValueError):
            stored = {}
        return _merge(DEFAULTS, stored)

    def get(self) -> dict[str, Any]:
        with self._lock:
            return copy.deepcopy(self._data)

    def update(self, patch: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = _merge(self._data, patch)
            interval = data["sync"].get("interval_sec")
            if not isinstance(interval, int) or interval < MIN_SYNC_INTERVAL:
                data["sync"]["interval_sec"] = max(MIN_SYNC_INTERVAL, int(interval or MIN_SYNC_INTERVAL))
            if data["monitor"].get("point_type") not in ("lp", "mr"):
                data["monitor"]["point_type"] = "mr"
            if not isinstance(data.get("ui"), dict):
                data["ui"] = copy.deepcopy(DEFAULTS["ui"])
            if data["ui"].get("theme") not in THEMES:
                data["ui"]["theme"] = "system"
            self._data = data
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
            os.replace(tmp, self.path)
            return copy.deepcopy(data)
