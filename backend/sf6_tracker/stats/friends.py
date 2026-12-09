"""The user's all-time record against a list of fighters (the Friends screen)."""

from __future__ import annotations

import sqlite3
from collections import defaultdict
from collections.abc import Iterable
from typing import Any

from .core import record

CHUNK = 500  # stay well under SQLite's bound-parameter limit


def head_to_head(conn: sqlite3.Connection, short_ids: Iterable[int]) -> dict[int, dict[str, Any]]:
    """Short id -> ``{"total": record, "by_type": {battle_type: record}}`` over every stored match.

    Covers all battle types and the full local history, LPP6 imports included,
    like the monitor's head-to-head. Fighters with no matches are left out.
    """
    ids = sorted({int(i) for i in short_ids})
    results: dict[int, dict[int, list[int]]] = defaultdict(lambda: defaultdict(list))
    for start in range(0, len(ids), CHUNK):
        chunk = ids[start:start + CHUNK]
        q = (f"SELECT player2_short_id, battle_type, player1_result FROM battle "
             f"WHERE player2_short_id IN ({','.join('?' * len(chunk))})")
        for sid, battle_type, result in conn.execute(q, chunk):
            results[sid][battle_type].append(result)
    out: dict[int, dict[str, Any]] = {}
    for sid, by_type in results.items():
        out[sid] = {
            "total": record(r for rs in by_type.values() for r in rs),
            "by_type": {bt: record(rs) for bt, rs in sorted(by_type.items())},
        }
    return out
