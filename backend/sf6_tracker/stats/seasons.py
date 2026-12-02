"""Season ("phase") history."""

from __future__ import annotations

import json
import sqlite3
import time
from typing import Any

from ..db import current_phase
from .core import record
from .filters import Filters, select_battles
from .peaks import phase_peaks


def phases(conn: sqlite3.Connection, now: int | None = None) -> dict[str, Any]:
    now = now or int(time.time())
    cur = current_phase(conn, now)
    rows = conn.execute("SELECT phase_id, start_at, end_at FROM phase ORDER BY phase_id DESC").fetchall()
    snap_ids = {r[0] for r in conn.execute("SELECT DISTINCT season_id FROM season_snapshot")}
    return {
        "current": cur,
        "phases": [
            {
                "phase_id": r["phase_id"],
                "start_at": r["start_at"],
                "end_at": r["end_at"],
                "closed": r["end_at"] < now,
                "has_snapshot": r["phase_id"] in snap_ids,
            }
            for r in rows
            if r["start_at"] <= now
        ],
    }


def phase_detail(conn: sqlite3.Connection, phase_id: int) -> dict[str, Any]:
    snaps = conn.execute(
        "SELECT type_id, mode_id, data, source, captured_at FROM season_snapshot WHERE season_id = ? "
        "ORDER BY type_id, mode_id",
        (phase_id,),
    ).fetchall()
    snapshot = []
    for s in snaps:
        data = json.loads(s["data"])
        for c in data.get("character_league_infos") or []:
            li = c.get("league_info") or {}
            # Buckler marks many characters "played" that never finished placement (LP -1).
            if not c.get("is_played") or (li.get("league_point") is None or li["league_point"] < 0):
                continue
            snapshot.append(
                {
                    "type_id": s["type_id"],
                    "mode_id": s["mode_id"],
                    "character_id": c.get("character_id"),
                    "league_point": li.get("league_point"),
                    "league_rank": li.get("league_rank"),
                    "master_league": li.get("master_league"),
                    "master_rating": li.get("master_rating"),
                    "master_rating_ranking": li.get("master_rating_ranking"),
                }
            )
    snapshot.sort(key=lambda c: -(c["league_point"] or -1))
    # Peak MR per character (phase peak MR source rules), never below the final MR shown.
    peaks = phase_peaks(conn, phase_id, {c["character_id"]: c["master_rating"] for c in snapshot})
    for c in snapshot:
        p = peaks.get(c["character_id"])
        c["peak_mr"] = p["peak_mr"] if p else None
        c["peak_source"] = p["source"] if p else None

    rows = select_battles(conn, Filters(phase=phase_id))
    by_type: dict[int, list[int]] = {}
    by_char: dict[int, list[int]] = {}
    for r in rows:
        by_type.setdefault(r["battle_type"], []).append(r["player1_result"])
        by_char.setdefault(r["player1_character_id"], []).append(r["player1_result"])
    return {
        "phase_id": phase_id,
        "snapshot": snapshot,
        "snapshot_source": snaps[0]["source"] if snaps else None,
        "totals": record(r["player1_result"] for r in rows),
        "by_battle_type": [{"battle_type": k, **record(v)} for k, v in sorted(by_type.items())],
        "by_character": sorted(
            ({"character_id": k, **record(v)} for k, v in by_char.items()), key=lambda x: -x["matches"]
        ),
    }
