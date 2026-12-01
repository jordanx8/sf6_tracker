"""SQLite connection management and schema migrations."""

from __future__ import annotations

import json
import re
import sqlite3
from importlib import resources
from pathlib import Path

MIGRATION_RE = re.compile(r"^(\d+)_.*\.sql$")


def connect(path: Path | str, *, readonly: bool = False) -> sqlite3.Connection:
    if readonly:
        uri = f"file:{Path(path).as_posix()}?mode=ro"
        conn = sqlite3.connect(uri, uri=True, check_same_thread=False)
    else:
        conn = sqlite3.connect(str(path), check_same_thread=False)
        conn.execute("PRAGMA journal_mode=WAL")
    # Explicit transactions only (BEGIN/COMMIT), so imports can be all-or-nothing.
    conn.isolation_level = None
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=5000")
    return conn


def _migrations() -> list[tuple[int, str, str]]:
    out = []
    for entry in resources.files("sf6_tracker.migrations").iterdir():
        m = MIGRATION_RE.match(entry.name)
        if m:
            out.append((int(m.group(1)), entry.name, entry.read_text(encoding="utf-8")))
    return sorted(out)


def _split_sql(sql: str) -> list[str]:
    lines = [ln for ln in sql.splitlines() if not ln.strip().startswith("--")]
    return [s.strip() for s in "\n".join(lines).split(";") if s.strip()]


def current_version(conn: sqlite3.Connection) -> int:
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY, name TEXT NOT NULL)"
    )
    row = conn.execute("SELECT MAX(version) FROM schema_version").fetchone()
    return row[0] or 0


def migrate(conn: sqlite3.Connection) -> list[str]:
    """Apply pending migrations, each in its own transaction. Returns names applied."""
    applied = []
    have = current_version(conn)
    for version, name, sql in _migrations():
        if version <= have:
            continue
        conn.execute("BEGIN")
        try:
            for stmt in _split_sql(sql):
                conn.execute(stmt)
            conn.execute("INSERT INTO schema_version(version, name) VALUES (?, ?)", (version, name))
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        applied.append(name)
    seed_reference_data(conn)
    return applied


def _refdata(name: str):
    text = resources.files("sf6_tracker.refdata").joinpath(name).read_text(encoding="utf-8")
    return json.loads(text)


def seed_reference_data(conn: sqlite3.Connection) -> None:
    """Insert phases and characters that are not already known."""
    conn.execute("BEGIN")
    try:
        for phase_id, (start, end) in _refdata("act.json").items():
            conn.execute(
                "INSERT OR IGNORE INTO phase(phase_id, start_at, end_at) VALUES (?, ?, ?)",
                (int(phase_id), start, end),
            )
        for c in _refdata("character.json"):
            conn.execute(
                "INSERT OR IGNORE INTO character(character_id, alpha, tool_name, sort, name) "
                "VALUES (?, ?, ?, ?, ?)",
                (c["character_id"], c["alpha"], c["tool_name"], c["sort"], c["name"]),
            )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise


def open_store(path: Path | str) -> sqlite3.Connection:
    conn = connect(path)
    migrate(conn)
    return conn


def phase_for(conn: sqlite3.Connection, ts: int) -> int | None:
    row = conn.execute(
        "SELECT phase_id FROM phase WHERE ? BETWEEN start_at AND end_at", (ts,)
    ).fetchone()
    return row[0] if row else None


def phase_range(conn: sqlite3.Connection, phase_id: int) -> tuple[int, int] | None:
    row = conn.execute("SELECT start_at, end_at FROM phase WHERE phase_id = ?", (phase_id,)).fetchone()
    return (row[0], row[1]) if row else None


def current_phase(conn: sqlite3.Connection, now: int) -> int | None:
    p = phase_for(conn, now)
    if p is not None:
        return p
    row = conn.execute("SELECT MAX(phase_id) FROM phase WHERE start_at <= ?", (now,)).fetchone()
    return row[0]
