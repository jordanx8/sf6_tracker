"""Battle log listing with the three aggregation modes."""

from __future__ import annotations

import sqlite3
from enum import Enum
from typing import Any

from ..codes import Result
from .core import battle_dict, record
from .filters import Filters, select_battles


class ViewMode(str, Enum):
    MATCHES = "matches"
    SETS = "sets"  # consecutive matches against the same opponent
    OPPONENTS = "opponents"  # every match against an opponent in the range


def _set_result(results: list[int]) -> int:
    wins = results.count(Result.WIN)
    losses = results.count(Result.LOSE)
    if wins > losses:
        return Result.WIN
    if losses > wins:
        return Result.LOSE
    return Result.DRAW


def _group_row(group: list[sqlite3.Row]) -> dict[str, Any]:
    """Aggregate row: latest match's details plus the group's totals."""
    latest = group[-1]
    rec = record(r["player1_result"] for r in group)
    out = battle_dict(latest)
    out.update(
        first_at=group[0]["uploaded_at"],
        total_battles=rec["matches"],
        wins=rec["wins"],
        losses=rec["losses"],
        draws=rec["draws"],
        result=_set_result([r["player1_result"] for r in group]),
    )
    return out


def consecutive_sets(rows_oldest_first: list[sqlite3.Row]) -> list[dict[str, Any]]:
    groups: list[list[sqlite3.Row]] = []
    for r in rows_oldest_first:
        if groups and groups[-1][-1]["player2_short_id"] == r["player2_short_id"]:
            groups[-1].append(r)
        else:
            groups.append([r])
    return [_group_row(g) for g in groups]


def by_opponent(rows_oldest_first: list[sqlite3.Row]) -> list[dict[str, Any]]:
    groups: dict[int, list[sqlite3.Row]] = {}
    for r in rows_oldest_first:
        groups.setdefault(r["player2_short_id"], []).append(r)
    return [_group_row(g) for g in groups.values()]


def battle_log(
    conn: sqlite3.Connection, f: Filters, mode: ViewMode = ViewMode.MATCHES, page: int = 0, page_size: int = 100
) -> dict[str, Any]:
    rows = select_battles(conn, f)
    summary = record(r["player1_result"] for r in rows)
    if mode is ViewMode.MATCHES:
        items = [battle_dict(r) for r in reversed(rows)]
        group_summary = None
    else:
        groups = consecutive_sets(rows) if mode is ViewMode.SETS else by_opponent(rows)
        groups.sort(key=lambda g: g["uploaded_at"], reverse=True)
        items = groups
        group_summary = record(g["result"] for g in groups)
    page_size = max(1, min(page_size, 1000))
    start = max(page, 0) * page_size
    return {
        "mode": mode.value,
        "summary": summary,
        "group_summary": group_summary,
        "total_items": len(items),
        "page": page,
        "page_size": page_size,
        "items": items[start : start + page_size],
    }
