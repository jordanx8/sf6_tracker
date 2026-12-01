"""The shared filter used by every analytics endpoint."""

from __future__ import annotations

import sqlite3

from pydantic import BaseModel, Field

from ..db import phase_range


class Filters(BaseModel):
    """All fields optional; an empty filter selects every battle.

    ``phase`` and ``date_from``/``date_to`` combine (intersection). Dates are
    unix seconds, inclusive.
    """

    my_character: int | None = None
    opponent_characters: list[int] = Field(default_factory=list)
    phase: int | None = None
    date_from: int | None = None
    date_to: int | None = None
    battle_type: int | None = None
    opponent_input_types: list[int] = Field(default_factory=list)
    opponent_short_id: int | None = None
    search: str | None = None


def where(conn: sqlite3.Connection, f: Filters) -> tuple[str, list]:
    clauses: list[str] = []
    params: list = []
    if f.my_character is not None:
        clauses.append("player1_character_id = ?")
        params.append(f.my_character)
    if f.opponent_characters:
        clauses.append(f"player2_character_id IN ({','.join('?' * len(f.opponent_characters))})")
        params.extend(f.opponent_characters)
    if f.phase is not None:
        rng = phase_range(conn, f.phase)
        if rng is None:
            clauses.append("0")  # unknown phase selects nothing
        else:
            clauses.append("uploaded_at BETWEEN ? AND ?")
            params.extend(rng)
    if f.date_from is not None:
        clauses.append("uploaded_at >= ?")
        params.append(f.date_from)
    if f.date_to is not None:
        clauses.append("uploaded_at <= ?")
        params.append(f.date_to)
    if f.battle_type is not None:
        clauses.append("battle_type = ?")
        params.append(f.battle_type)
    if f.opponent_input_types:
        clauses.append(f"player2_battle_input_type IN ({','.join('?' * len(f.opponent_input_types))})")
        params.extend(f.opponent_input_types)
    if f.opponent_short_id is not None:
        clauses.append("player2_short_id = ?")
        params.append(f.opponent_short_id)
    if f.search:
        clauses.append("player2_fighter_id LIKE ? ESCAPE '\\'")
        escaped = f.search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params.append(f"%{escaped}%")
    return (" AND ".join(clauses) or "1"), params


def select_battles(conn: sqlite3.Connection, f: Filters, *, newest_first: bool = False) -> list[sqlite3.Row]:
    sql, params = where(conn, f)
    order = "DESC" if newest_first else "ASC"
    return conn.execute(
        f"SELECT * FROM battle WHERE {sql} ORDER BY uploaded_at {order}, replay_id {order}", params
    ).fetchall()
