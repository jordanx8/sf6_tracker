"""Cached Buckler profiles (the user's and recent opponents')."""

from __future__ import annotations

import json
import sqlite3
import time
from typing import Any


def save_profile(conn: sqlite3.Connection, short_id: int, summary: dict[str, Any],
                 extra: dict[str, Any] | None = None, now: int | None = None) -> None:
    doc = {"summary": summary, **(extra or {})}
    conn.execute(
        "INSERT INTO profile_cache(short_id, data, fetched_at) VALUES (?, ?, ?) "
        "ON CONFLICT(short_id) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at",
        (short_id, json.dumps(doc), now or int(time.time())),
    )


def load_profile(conn: sqlite3.Connection, short_id: int | None) -> dict[str, Any] | None:
    if short_id is None:
        return None
    row = conn.execute("SELECT data, fetched_at FROM profile_cache WHERE short_id = ?", (short_id,)).fetchone()
    if row is None:
        return None
    doc = json.loads(row["data"])
    doc["fetched_at"] = row["fetched_at"]
    return doc


def my_short_id(conn: sqlite3.Connection) -> int | None:
    row = conn.execute(
        "SELECT player1_short_id FROM battle ORDER BY uploaded_at DESC LIMIT 1"
    ).fetchone()
    return row[0] if row else None
