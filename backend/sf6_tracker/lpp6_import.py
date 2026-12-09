"""Back up and import LPP6 user data.

Flow (see openspec legacy-data-migration):

1. ``validate_source``  - find ``user/lpp_<sid>.db`` (and optional ``act_data.db``)
2. ``backup``           - copy the whole ``user`` folder to ``backups/lpp6-<ts>/``
                          with a SHA-256 manifest. The LPP6 folder is only read.
3. ``import_backup``    - one transaction: insert battles (skip known replay_ids)
                          and closed-phase snapshots, then verify every source
                          row field by field. Any mismatch rolls everything back.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import sqlite3
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path

from .codes import BATTLE_COLUMNS, RANDOM_CHARACTER_ID, Result
from .db import connect

BATTLE_DB_RE = re.compile(r"^lpp_(\d+)\.db$")
SNAPSHOT_DB = "act_data.db"
MANIFEST = "MANIFEST.json"
SOURCE_MANIFEST = "SOURCE_MANIFEST.json"
COPY_ATTEMPTS = 3
IDENTITY_COLUMNS = (
    "replay_id", "uploaded_at", "battle_type", "player1_character_id",
    "player2_character_id", "player2_short_id", "player1_result",
)


class Lpp6ImportError(Exception):
    """Import could not run or was rolled back. ``str(e)`` is user-facing."""


class VerificationError(Lpp6ImportError):
    pass


@dataclass
class SourceInfo:
    user_dir: Path
    battle_db: Path
    snapshot_db: Path | None
    short_id: int


@dataclass
class ImportSummary:
    source_path: str
    backup_path: str
    short_id: int
    battles_in_source: int = 0
    battles_added: int = 0
    battles_skipped: int = 0
    snapshots_in_source: int = 0
    snapshots_added: int = 0
    wins: int = 0
    losses: int = 0
    draws: int = 0
    first_match_at: int | None = None
    last_match_at: int | None = None
    checks: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)

    def describe(self) -> str:
        def fmt(ts):
            return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M") if ts else "-"

        return "\n".join(
            [
                f"Backup:            {self.backup_path}",
                f"Battles in LPP6:   {self.battles_in_source}",
                f"  added:           {self.battles_added}",
                f"  already present: {self.battles_skipped}",
                f"Season snapshots:  {self.snapshots_in_source} ({self.snapshots_added} added)",
                f"Wins/Losses/Draws: {self.wins} / {self.losses} / {self.draws}",
                f"Match dates:       {fmt(self.first_match_at)} -> {fmt(self.last_match_at)}",
                "Verification:      passed (" + ", ".join(self.checks) + ")",
            ]
        )


# --------------------------------------------------------------------------- source


def validate_source(path: Path | str) -> SourceInfo:
    """Accept the LPP6 install folder or its ``user`` folder."""
    p = Path(path)
    if not p.is_dir():
        raise Lpp6ImportError(f"Folder not found: {p}")
    user_dir = p / "user" if (p / "user").is_dir() else p
    matches = sorted(f for f in user_dir.iterdir() if f.is_file() and BATTLE_DB_RE.match(f.name))
    if not matches:
        raise Lpp6ImportError(
            f"No LPP6 battle database found in {user_dir}. "
            "Expected a file named lpp_<your id>.db inside the LPP6 'user' folder."
        )
    if len(matches) > 1:
        raise Lpp6ImportError(
            "Found more than one LPP6 battle database (" + ", ".join(m.name for m in matches) + "). "
            "Only one account per install is supported."
        )
    battle_db = matches[0]
    try:
        conn = connect(battle_db, readonly=True)
        try:
            cols = [r[1] for r in conn.execute("PRAGMA table_info(battle)")]
        finally:
            conn.close()
    except sqlite3.DatabaseError as e:
        raise Lpp6ImportError(f"{battle_db.name} is not a readable SQLite database: {e}") from e
    missing = [c for c in BATTLE_COLUMNS if c not in cols]
    if missing:
        raise Lpp6ImportError(
            f"{battle_db.name} does not look like an LPP6 battle database "
            f"(missing 'battle' table columns: {', '.join(missing[:5])})."
        )
    snapshot_db = user_dir / SNAPSHOT_DB
    return SourceInfo(
        user_dir=user_dir,
        battle_db=battle_db,
        snapshot_db=snapshot_db if snapshot_db.is_file() else None,
        short_id=int(BATTLE_DB_RE.match(battle_db.name).group(1)),
    )


# --------------------------------------------------------------------------- backup


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _copy_stable(src: Path, dst: Path) -> str:
    """Copy ``src`` and return its hash, retrying if it changed mid-copy.

    LPP6 may still be running and writing its database, so a copy is only
    accepted when the source hash is identical before and after copying and
    the copy's hash matches.
    """
    for _ in range(COPY_ATTEMPTS):
        before = sha256_file(src)
        shutil.copy2(src, dst)
        after = sha256_file(src)
        copied = sha256_file(dst)
        if before == after == copied:
            if dst.suffix == ".db":
                _check_sqlite(dst)
            return copied
        time.sleep(0.5)
    raise Lpp6ImportError(
        f"{src.name} kept changing while it was being copied. Close LPP6 and try again."
    )


def _check_sqlite(path: Path) -> None:
    conn = connect(path, readonly=True)
    try:
        result = conn.execute("PRAGMA quick_check").fetchone()[0]
    finally:
        conn.close()
    if result != "ok":
        raise Lpp6ImportError(f"Backup copy of {path.name} failed the SQLite integrity check: {result}")


def backup(source: SourceInfo, backups_dir: Path, now: float | None = None) -> Path:
    """Copy the LPP6 ``user`` folder to ``backups_dir/lpp6-<timestamp>/``."""
    stamp = datetime.fromtimestamp(now or time.time()).strftime("%Y%m%d-%H%M%S")
    dest = backups_dir / f"lpp6-{stamp}"
    n = 1
    while dest.exists():
        n += 1
        dest = backups_dir / f"lpp6-{stamp}-{n}"
    files = []
    try:
        dest.mkdir(parents=True)
        for src in sorted(source.user_dir.rglob("*")):
            if not src.is_file():
                continue
            rel = src.relative_to(source.user_dir)
            if rel.as_posix() == MANIFEST:
                # Importing from an earlier backup: keep its manifest under another name.
                rel = Path(SOURCE_MANIFEST)
            dst = dest / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            digest = _copy_stable(src, dst)
            files.append({"path": rel.as_posix(), "size": dst.stat().st_size, "sha256": digest})
        manifest = {
            "created_at": datetime.fromtimestamp(now or time.time()).isoformat(timespec="seconds"),
            "source": str(source.user_dir),
            "short_id": source.short_id,
            "files": files,
        }
        (dest / MANIFEST).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    except Lpp6ImportError:
        shutil.rmtree(dest, ignore_errors=True)
        raise
    except OSError as e:
        shutil.rmtree(dest, ignore_errors=True)
        raise Lpp6ImportError(f"Backup failed, nothing was imported: {e}") from e
    return dest


def verify_manifest(backup_dir: Path) -> None:
    manifest = json.loads((backup_dir / MANIFEST).read_text(encoding="utf-8"))
    for f in manifest["files"]:
        if sha256_file(backup_dir / f["path"]) != f["sha256"]:
            raise Lpp6ImportError(f"Backup file {f['path']} does not match its manifest hash.")


# --------------------------------------------------------------------------- import


def _read_source_battles(battle_db: Path) -> list[tuple]:
    conn = connect(battle_db, readonly=True)
    try:
        cols = ", ".join(f'"{c}"' for c in BATTLE_COLUMNS)
        return [tuple(r) for r in conn.execute(f"SELECT {cols} FROM battle")]
    finally:
        conn.close()


def _read_source_snapshots(snapshot_db: Path | None) -> list[tuple]:
    if snapshot_db is None:
        return []
    conn = connect(snapshot_db, readonly=True)
    try:
        return [
            tuple(r)
            for r in conn.execute(
                "SELECT season_id, type_id, mode_id, act_data, created_at FROM closed_act_data"
            )
        ]
    finally:
        conn.close()


def _insert_battles(conn: sqlite3.Connection, rows: list[tuple], ingested_at: int) -> int:
    cols = list(BATTLE_COLUMNS) + ["source", "ingested_at"]
    sql = (
        f"INSERT INTO battle({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))}) "
        "ON CONFLICT(replay_id) DO NOTHING"
    )
    added = 0
    for row in rows:
        cur = conn.execute(sql, row + ("lpp6", ingested_at))
        added += cur.rowcount
    # LPP6 kept the character-select pick, so a Random pick arrives as the Random id; flag it
    # (buckler-sync "Repair stored Random picks"). The next sync repairs any Buckler still lists.
    for p in ("player1", "player2"):
        conn.execute(
            f"UPDATE battle SET {p}_random_pick = 1 WHERE {p}_character_id = ? AND {p}_random_pick = 0",
            (RANDOM_CHARACTER_ID,),
        )
    return added


def _insert_snapshots(conn: sqlite3.Connection, rows: list[tuple], captured_at: int) -> int:
    added = 0
    for season_id, type_id, mode_id, data, created_at in rows:
        cur = conn.execute(
            "INSERT INTO season_snapshot(season_id, type_id, mode_id, data, source, created_at, captured_at) "
            "VALUES (?, ?, ?, ?, 'lpp6', ?, ?) ON CONFLICT(season_id, type_id, mode_id) DO NOTHING",
            (season_id, type_id, mode_id, data, created_at, captured_at),
        )
        added += cur.rowcount
    return added


def _verify(conn: sqlite3.Connection, battles: list[tuple], snapshots: list[tuple]) -> list[str]:
    """Raise VerificationError unless every source record is present and identical."""
    cols = ", ".join(BATTLE_COLUMNS)
    rid = BATTLE_COLUMNS.index("replay_id")
    for src in battles:
        row = conn.execute(
            f"SELECT {cols}, source FROM battle WHERE replay_id = ?", (src[rid],)
        ).fetchone()
        if row is None:
            raise VerificationError(f"Battle {src[rid]} is missing after import.")
        # A match already stored by Buckler sync is kept as-is; it must be the
        # same match, but sync may legitimately differ in minor fields.
        checked = BATTLE_COLUMNS if row["source"] == "lpp6" else IDENTITY_COLUMNS
        for name in checked:
            i = BATTLE_COLUMNS.index(name)
            a, b = src[i], row[i]
            if a != b or type(a) is not type(b):
                raise VerificationError(
                    f"Battle {src[rid]}: field {name} differs after import ({a!r} != {b!r})."
                )

    # Aggregate cross-checks over the imported replay_ids.
    conn.execute("CREATE TEMP TABLE IF NOT EXISTS _src_ids(replay_id TEXT PRIMARY KEY)")
    conn.execute("DELETE FROM _src_ids")
    conn.executemany("INSERT INTO _src_ids VALUES (?)", [(b[rid],) for b in battles])
    got = conn.execute(
        "SELECT COUNT(*), SUM(player1_result = 1), SUM(player1_result = 2), SUM(player1_result = 0), "
        "MIN(uploaded_at), MAX(uploaded_at) FROM battle WHERE replay_id IN (SELECT replay_id FROM _src_ids)"
    ).fetchone()
    expected = _aggregate(battles)
    conn.execute("DROP TABLE _src_ids")
    if tuple(v or 0 for v in got) != tuple(v or 0 for v in expected):
        raise VerificationError(f"Totals differ after import: expected {expected}, got {tuple(got)}.")

    for season_id, type_id, mode_id, data, _ in snapshots:
        row = conn.execute(
            "SELECT data, source FROM season_snapshot WHERE season_id=? AND type_id=? AND mode_id=?",
            (season_id, type_id, mode_id),
        ).fetchone()
        if row is None:
            raise VerificationError(f"Season snapshot for phase {season_id} is missing after import.")
        if row["source"] == "lpp6" and row["data"] != data:
            raise VerificationError(f"Season snapshot for phase {season_id} differs after import.")
    return ["every battle field-by-field", "count/W/L/D/date totals", "season snapshots"]


def _aggregate(battles: list[tuple]) -> tuple:
    res = BATTLE_COLUMNS.index("player1_result")
    ts = BATTLE_COLUMNS.index("uploaded_at")
    times = [b[ts] for b in battles]
    return (
        len(battles),
        sum(1 for b in battles if b[res] == Result.WIN),
        sum(1 for b in battles if b[res] == Result.LOSE),
        sum(1 for b in battles if b[res] == Result.DRAW),
        min(times) if times else None,
        max(times) if times else None,
    )


def import_backup(conn: sqlite3.Connection, backup_dir: Path, source_path: str = "") -> ImportSummary:
    """Import a backup folder into the store in a single verified transaction."""
    verify_manifest(backup_dir)
    info = validate_source(backup_dir)
    battles = _read_source_battles(info.battle_db)
    snapshots = _read_source_snapshots(info.snapshot_db)
    now = int(time.time())

    summary = ImportSummary(
        source_path=source_path or str(backup_dir),
        backup_path=str(backup_dir),
        short_id=info.short_id,
        battles_in_source=len(battles),
        snapshots_in_source=len(snapshots),
    )
    conn.execute("BEGIN IMMEDIATE")
    try:
        summary.battles_added = _insert_battles(conn, battles, now)
        summary.snapshots_added = _insert_snapshots(conn, snapshots, now)
        summary.checks = _verify(conn, battles, snapshots)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    summary.battles_skipped = summary.battles_in_source - summary.battles_added
    (_, summary.wins, summary.losses, summary.draws, summary.first_match_at, summary.last_match_at) = _aggregate(
        battles
    )
    return summary


def _log(conn, started_at, source_path, backup_path, status, summary=None, message=None):
    conn.execute(
        "INSERT INTO import_log(started_at, source_path, backup_path, status, battles_added, "
        "battles_skipped, snapshots_added, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            started_at,
            source_path,
            backup_path,
            status,
            summary.battles_added if summary else None,
            summary.battles_skipped if summary else None,
            summary.snapshots_added if summary else None,
            message,
        ),
    )


def run_import(conn: sqlite3.Connection, lpp6_path: Path | str, backups_dir: Path) -> ImportSummary:
    """Validate, back up, import and verify. Raises Lpp6ImportError on any failure."""
    started = int(time.time())
    backup_dir = None
    try:
        source = validate_source(lpp6_path)
        backup_dir = backup(source, backups_dir)
        summary = import_backup(conn, backup_dir, source_path=str(source.user_dir))
    except Exception as e:
        _log(conn, started, str(lpp6_path), str(backup_dir) if backup_dir else None, "failed", message=str(e))
        if isinstance(e, Lpp6ImportError):
            raise
        raise Lpp6ImportError(f"Import failed, nothing was changed: {e}") from e
    _log(conn, started, summary.source_path, summary.backup_path, "ok", summary)
    return summary
