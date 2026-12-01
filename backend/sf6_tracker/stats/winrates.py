"""Win-rate breakdowns over a filtered set of battles."""

from __future__ import annotations

import sqlite3
from collections import defaultdict
from datetime import datetime, tzinfo
from typing import Any

from .core import record
from .filters import Filters, select_battles


def _local(ts: int, tz: tzinfo | None) -> datetime:
    return datetime.fromtimestamp(ts, tz) if tz else datetime.fromtimestamp(ts)


def _grouped(rows, key) -> dict[Any, list[int]]:
    groups: dict[Any, list[int]] = defaultdict(list)
    for r in rows:
        groups[key(r)].append(r["player1_result"])
    return groups


def by_opponent_character(conn: sqlite3.Connection, f: Filters) -> list[dict]:
    rows = select_battles(conn, f)
    out = [{"character_id": k, **record(v)} for k, v in _grouped(rows, lambda r: r["player2_character_id"]).items()]
    return sorted(out, key=lambda x: (-x["matches"], x["character_id"]))


def by_league(conn: sqlite3.Connection, f: Filters) -> list[dict]:
    rows = select_battles(conn, f)
    groups = _grouped(rows, lambda r: r["player2_league_rank"])
    return sorted(({"league_rank": k, **record(v)} for k, v in groups.items()), key=lambda x: x["league_rank"] or 0)


def daily_trend(conn: sqlite3.Connection, f: Filters, tz: tzinfo | None = None) -> list[dict]:
    rows = select_battles(conn, f)
    groups = _grouped(rows, lambda r: _local(r["uploaded_at"], tz).date().isoformat())
    out, cum_w, cum_l = [], 0, 0
    for day in sorted(groups):
        rec = record(groups[day])
        cum_w += rec["wins"]
        cum_l += rec["losses"]
        cum_rate = round(100.0 * cum_w / (cum_w + cum_l), 2) if cum_w + cum_l else None
        out.append({"date": day, **rec, "cumulative_win_rate": cum_rate})
    return out


def by_hour(conn: sqlite3.Connection, f: Filters, tz: tzinfo | None = None) -> list[dict]:
    rows = select_battles(conn, f)
    groups = _grouped(rows, lambda r: _local(r["uploaded_at"], tz).hour)
    return [{"hour": h, **record(groups[h])} for h in sorted(groups)]


def matchup_grid(conn: sqlite3.Connection, f: Filters) -> dict[str, list[dict]]:
    """My character x opponent character, plus opponent control type breakdown."""
    rows = select_battles(conn, f)
    pairs = _grouped(rows, lambda r: (r["player1_character_id"], r["player2_character_id"]))
    controls = _grouped(rows, lambda r: (r["player1_character_id"], r["player2_battle_input_type"]))
    return {
        "pairs": sorted(
            ({"my_character_id": a, "opponent_character_id": b, **record(v)} for (a, b), v in pairs.items()),
            key=lambda x: (x["my_character_id"], -x["matches"]),
        ),
        "by_control": sorted(
            ({"my_character_id": a, "opponent_input_type": b, **record(v)} for (a, b), v in controls.items()),
            key=lambda x: (x["my_character_id"], x["opponent_input_type"]),
        ),
    }
