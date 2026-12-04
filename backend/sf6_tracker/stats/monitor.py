"""Live monitor statistics (LPP6 "Monitor" screen)."""

from __future__ import annotations

import sqlite3
import time
from typing import Any

from ..codes import BattleType, is_real_lp, is_real_mr
from ..db import current_phase
from ..profiles import load_profile, my_short_id
from .core import battle_dict, max_streaks, record
from .filters import Filters, select_battles
from .peaks import phase_peak

RECENT_LIMIT = 30


def _point_before(conn, character_id: int, before: int, col: str, real) -> int | None:
    """Latest real LP/MR for a character from a Rank match before a time."""
    for (v,) in conn.execute(
        f"SELECT {col} FROM battle WHERE player1_character_id = ? AND battle_type = ? AND uploaded_at < ? "
        "ORDER BY uploaded_at DESC LIMIT 20",
        (character_id, BattleType.RANK, before),
    ):
        if real(v):
            return v
    return None


def _profile_points(profile: dict[str, Any] | None, character_id: int, latest_at: int) -> dict[str, int | None]:
    """Current LP/MR from a profile fetched after the latest match.

    Battle-log values are recorded at the start of each match, so the latest
    match's LP/MR is one result behind; a fresh profile has the real current value.
    """
    if not profile or (profile.get("fetched_at") or 0) < latest_at:
        return {}
    for c in (profile.get("summary") or {}).get("character_league") or []:
        if c.get("character_id") == character_id:
            return {"lp": c.get("league_point"), "mr": c.get("master_rating")}
    return {}


def _points(conn, character_id: int | None, session_start: int,
            profile: dict[str, Any] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {"lp": None, "mr": None, "start_lp": None, "start_mr": None,
                           "lp_delta": None, "mr_delta": None}
    if character_id is None:
        return out
    far_future = 2**40
    latest = conn.execute(
        "SELECT MAX(uploaded_at) FROM battle WHERE player1_character_id = ?", (character_id,)).fetchone()[0] or 0
    fresh = _profile_points(profile, character_id, latest)
    for key, col, real in (("lp", "player1_league_point", is_real_lp), ("mr", "player1_master_rating", is_real_mr)):
        current = fresh.get(key) if real(fresh.get(key)) else _point_before(conn, character_id, far_future, col, real)
        # Values are recorded at the start of each match, so the session's first
        # Rank match holds the points at session start. The last match before the
        # session holds its value *before* that match's result, one result too early.
        row = conn.execute(
            f"SELECT {col} FROM battle WHERE player1_character_id = ? AND battle_type = ? AND uploaded_at >= ? "
            "ORDER BY uploaded_at ASC LIMIT 1",
            (character_id, BattleType.RANK, session_start),
        ).fetchone()
        start = row[0] if row and real(row[0]) else current
        out[key] = current
        out[f"start_{key}"] = start
        out[f"{key}_delta"] = current - start if current is not None and start is not None else None
    return out


def monitor(conn: sqlite3.Connection, session_start: int, battle_type: int | None = BattleType.RANK,
            now: int | None = None) -> dict[str, Any]:
    now = now or int(time.time())
    phase = current_phase(conn, now)

    latest = conn.execute("SELECT * FROM battle ORDER BY uploaded_at DESC LIMIT 1").fetchone()
    my_char = latest["player1_character_id"] if latest else None
    me_id = my_short_id(conn)
    my_profile = load_profile(conn, me_id)

    session_rows = select_battles(conn, Filters(battle_type=battle_type, date_from=session_start))
    session_results = [r["player1_result"] for r in session_rows]

    last100 = conn.execute(
        "SELECT player1_result FROM battle WHERE player1_character_id = ? "
        + ("AND battle_type = ? " if battle_type is not None else "")
        + "ORDER BY uploaded_at DESC LIMIT 100",
        (my_char, battle_type) if battle_type is not None else (my_char,),
    ).fetchall()

    recent_rows = select_battles(conn, Filters(battle_type=battle_type), newest_first=True)[:RECENT_LIMIT]

    opponent = None
    matchup = None
    if latest is not None:
        opp_id = latest["player2_short_id"]
        opp_char = latest["player2_character_id"]
        h2h_rows = select_battles(conn, Filters(opponent_short_id=opp_id))
        profile = load_profile(conn, opp_id)
        opponent = {
            "short_id": opp_id,
            "name": latest["player2_fighter_id"],
            "character_id": opp_char,
            "input_type": latest["player2_battle_input_type"],
            "lp": latest["player2_league_point"],
            "mr": latest["player2_master_rating"],
            "head_to_head": record(r["player1_result"] for r in h2h_rows),
            "profile": profile.get("summary") if profile else None,
            "character_usage": profile.get("character_usage") if profile else None,
            "profile_fetched_at": profile.get("fetched_at") if profile else None,
        }
        matchup = {
            "my_character_id": my_char,
            "opponent_character_id": opp_char,
            "phase": phase,
            **record(
                r["player1_result"]
                for r in select_battles(
                    conn, Filters(my_character=my_char, opponent_characters=[opp_char], phase=phase)
                )
            ),
        }

    vs_all = {
        "my_character_id": my_char,
        "phase": phase,
        **record(r["player1_result"] for r in select_battles(conn, Filters(my_character=my_char, phase=phase))),
    }

    summary = (my_profile or {}).get("summary") or {}
    points = _points(conn, my_char, session_start, my_profile)
    return {
        "now": now,
        "phase": phase,
        "session_start": session_start,
        "battle_type": battle_type,
        "me": {
            "short_id": me_id,
            "fighter_id": latest["player1_fighter_id"] if latest else summary.get("fighter_id"),
            "character_id": my_char,
            **points,
            "phase_peak": phase_peak(conn, phase, my_char, points["mr"], now),
        },
        "session": {**record(session_results), **max_streaks(session_results)},
        "last_100": {"character_id": my_char, **record(r[0] for r in last100)},
        "matchup": matchup,
        "vs_all": vs_all,
        "recent": [battle_dict(r) for r in recent_rows],
        "opponent": opponent,
        "ranking": (my_profile or {}).get("ranking"),
        "battle_stats": summary.get("battle_stats"),
        "profile_fetched_at": (my_profile or {}).get("fetched_at"),
    }
