"""LP / MR progression for the Points screen."""

from __future__ import annotations

import sqlite3
from enum import Enum
from typing import Any

from ..codes import is_real_lp, is_real_mr
from .core import max_streaks, record
from .filters import Filters, select_battles
from .winrates import by_opponent_character


class PointType(str, Enum):
    LP = "lp"
    MR = "mr"


def point_history(conn: sqlite3.Connection, f: Filters, point_type: PointType) -> dict[str, Any]:
    rows = select_battles(conn, f)
    col, real = (
        ("player1_league_point", is_real_lp) if point_type is PointType.LP else ("player1_master_rating", is_real_mr)
    )
    series = [
        {
            "uploaded_at": r["uploaded_at"],
            "value": r[col],
            "result": r["player1_result"],
            "opponent_character_id": r["player2_character_id"],
            "my_character_id": r["player1_character_id"],
        }
        for r in rows
        if real(r[col])
    ]
    stats: dict[str, Any] = {"current": None, "change": None, "min": None, "max": None, "avg": None}
    if series:
        lo = min(series, key=lambda p: (p["value"], p["uploaded_at"]))
        hi = max(series, key=lambda p: (p["value"], -p["uploaded_at"]))
        stats = {
            "current": series[-1]["value"],
            "change": series[-1]["value"] - series[0]["value"],
            "min": {"value": lo["value"], "at": lo["uploaded_at"]},
            "max": {"value": hi["value"], "at": hi["uploaded_at"]},
            "avg": round(sum(p["value"] for p in series) / len(series)),
        }
    return {
        "point_type": point_type.value,
        "summary": record(r["player1_result"] for r in rows),
        # Longest runs of wins and losses over every match in range (draws break both).
        "streaks": max_streaks([r["player1_result"] for r in rows]),
        "series": series,
        "stats": stats,
        "by_opponent_character": by_opponent_character(conn, f),
    }
