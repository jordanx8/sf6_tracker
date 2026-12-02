"""The user's Windows regional time and date format (time-format spec).

WebView2 formats with its UI language's defaults and ignores Windows Region overrides
(for example a 24-hour clock on English (US)), so the backend reads the user's settings
from the registry and the UI formats from these patterns.
"""

from __future__ import annotations

import sys
from typing import Any, Callable

INTERNATIONAL = r"Control Panel\International"

# Registry value -> key in the returned dict.
FIELDS = {
    "LocaleName": "locale",
    "sShortTime": "short_time",  # e.g. "h:mm tt", "HH:mm"
    "sTimeFormat": "long_time",  # e.g. "h:mm:ss tt", "HH:mm:ss"
    "sShortDate": "short_date",  # e.g. "M/d/yyyy", "dd/MM/yyyy"
    "iTime": "itime",  # "0" = 12-hour, "1" = 24-hour
    "s1159": "am",
    "s2359": "pm",
}


def _read_registry() -> dict[str, str]:
    import winreg

    out: dict[str, str] = {}
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, INTERNATIONAL) as key:
        for name in FIELDS:
            try:
                value, _ = winreg.QueryValueEx(key, name)
            except OSError:
                continue
            if isinstance(value, str):
                out[name] = value
    return out


def _hour12(short_time: str | None, itime: str | None) -> bool | None:
    """12-hour clock? Taken from the short time pattern, else iTime, else unknown."""
    if short_time:
        has_h, has_hh = "h" in short_time, "H" in short_time
        if has_h != has_hh:
            return has_h
    if itime in ("0", "1"):
        return itime == "0"
    return None


def time_format(reader: Callable[[], dict[str, str]] | None = None) -> dict[str, Any]:
    """The user's format, with None for anything unavailable (the UI then uses defaults)."""
    raw: dict[str, str] = {}
    if reader is not None or sys.platform == "win32":
        try:
            raw = (reader or _read_registry)()
        except OSError:
            raw = {}
    out: dict[str, Any] = {key: (raw.get(name) or None) for name, key in FIELDS.items() if key != "itime"}
    out["hour12"] = _hour12(raw.get("sShortTime"), raw.get("iTime"))
    return out
