"""Live monitor statistics (LPP6 "Monitor" screen)."""

from __future__ import annotations

import sqlite3
import time
from typing import Any

from ..codes import BattleType, Result, is_real_lp, is_real_mr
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


def _running_set_scores(rows_oldest_first: list[sqlite3.Row]) -> dict[str, tuple[int, int]]:
    """replay_id -> the user's (wins, losses) in that match's set, up to and including it.

    A set is a run of consecutive matches against the same opponent (as in the set strip). Walking the
    whole filtered history means a set cut off by the recent list still counts from its first match.
    """
    out: dict[str, tuple[int, int]] = {}
    opp = None
    wins = losses = 0
    for r in rows_oldest_first:
        if r["player2_short_id"] != opp:
            opp, wins, losses = r["player2_short_id"], 0, 0
        if r["player1_result"] == Result.WIN:
            wins += 1
        elif r["player1_result"] == Result.LOSE:
            losses += 1
        out[r["replay_id"]] = (wins, losses)
    return out


def _point_changes(conn, recent_rows: list[sqlite3.Row],
                   profile: dict[str, Any] | None) -> dict[str, dict[str, int | None]]:
    """replay_id -> {"lp_change", "mr_change"} for the Rank matches among ``recent_rows`` (design D3).

    Stored LP/MR are recorded at the start of each match, so a match's change is the value at the next
    Rank match with the same character, in the same phase, minus its own. A character's latest Rank match
    takes the next value from a profile fetched after it in the same phase. Unknown -> None.
    """
    ranked = [r for r in recent_rows if r["battle_type"] == BattleType.RANK]
    if not ranked:
        return {}
    wanted = {r["replay_id"] for r in ranked}
    phases = conn.execute("SELECT phase_id, start_at, end_at FROM phase").fetchall()

    def phase_of(ts: int | None) -> int | None:
        if ts is None:
            return None
        return next((p for p, a, b in phases if a <= ts <= b), None)

    def from_profile(character_id: int, played_at: int) -> tuple[int | None, int | None, int | None] | None:
        fetched_at = (profile or {}).get("fetched_at")
        if not fetched_at or fetched_at <= played_at:
            return None
        pts = _profile_points(profile, character_id, played_at)
        return (fetched_at, pts.get("lp"), pts.get("mr")) if pts else None

    rows = conn.execute(
        "SELECT replay_id, uploaded_at, player1_character_id, player1_league_point, player1_master_rating "
        "FROM battle WHERE battle_type = ? AND uploaded_at >= ? ORDER BY uploaded_at DESC, replay_id DESC",
        (BattleType.RANK, min(r["uploaded_at"] for r in ranked)),
    ).fetchall()
    out: dict[str, dict[str, int | None]] = {}
    nxt: dict[int, tuple[int | None, int | None, int | None] | None] = {}  # character -> (at, lp, mr) after
    for r in rows:  # newest first
        char, at = r["player1_character_id"], r["uploaded_at"]
        after = nxt[char] if char in nxt else from_profile(char, at)
        if r["replay_id"] in wanted:
            phase = phase_of(at)
            same_phase = after is not None and phase is not None and phase_of(after[0]) == phase
            lp, mr = r["player1_league_point"], r["player1_master_rating"]
            out[r["replay_id"]] = {
                "lp_change": after[1] - lp if same_phase and is_real_lp(after[1]) and is_real_lp(lp) else None,
                "mr_change": after[2] - mr if same_phase and is_real_mr(after[2]) and is_real_mr(mr) else None,
            }
        nxt[char] = (at, r["player1_league_point"], r["player1_master_rating"])
    return out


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

    history = select_battles(conn, Filters(battle_type=battle_type), newest_first=True)
    recent_rows = history[:RECENT_LIMIT]
    set_scores = _running_set_scores(list(reversed(history)))
    changes = _point_changes(conn, recent_rows, my_profile)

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
        "recent": [
            {
                **battle_dict(r),
                "set_wins": set_scores[r["replay_id"]][0],
                "set_losses": set_scores[r["replay_id"]][1],
                **changes.get(r["replay_id"], {"lp_change": None, "mr_change": None}),
            }
            for r in recent_rows
        ],
        "opponent": opponent,
        "ranking": (my_profile or {}).get("ranking"),
        "battle_stats": summary.get("battle_stats"),
        "profile_fetched_at": (my_profile or {}).get("fetched_at"),
    }
