"""Peak MR per phase and character (live-monitor "Phase peak MR source").

Buckler's highest MR first; otherwise the highest MR in the user's stored Ranked
matches for the phase (placeholder 0s ignored), marked as coming from matches.
For the current phase the peak is raised to the current MR: Buckler's highest can
lag a match behind, and a stored match's MR is the value before that match.
"""

from __future__ import annotations

import sqlite3
import time
from typing import Any

from ..codes import BattleType, is_real_mr
from ..db import current_phase, phase_range


def buckler_peaks(conn: sqlite3.Connection, season_id: int) -> dict[int, int]:
    return {r[0]: r[1] for r in conn.execute(
        "SELECT character_id, peak_mr FROM phase_peak WHERE season_id = ? AND source = 'buckler'", (season_id,))}


def match_peaks(conn: sqlite3.Connection, season_id: int) -> dict[int, int]:
    """Highest real MR per character in the stored Ranked matches of a phase."""
    rng = phase_range(conn, season_id)
    if rng is None:
        return {}
    out: dict[int, int] = {}
    for cid, mr in conn.execute(
        "SELECT player1_character_id, player1_master_rating FROM battle "
        "WHERE battle_type = ? AND uploaded_at BETWEEN ? AND ? AND player1_master_rating > 0",
        (BattleType.RANK, *rng),
    ):
        if is_real_mr(mr) and mr > out.get(cid, 0):
            out[cid] = mr
    return out


def _resolve(buckler: int | None, matches: int | None, floor: int | None) -> dict[str, Any] | None:
    if buckler is not None:
        peak, source = buckler, "buckler"
    elif matches is not None:
        peak, source = matches, "matches"
    elif floor is not None:
        peak, source = floor, "matches"
    else:
        return None
    if floor is not None and floor > peak:
        peak = floor
    return {"peak_mr": peak, "source": source}


def phase_peaks(conn: sqlite3.Connection, season_id: int,
                floors: dict[int, int | None] | None = None) -> dict[int, dict[str, Any]]:
    """Peak for every character with data in a phase. ``floors`` raise a character's peak
    (the current MR in the current phase, or the final MR of a closed one)."""
    b, m, f = buckler_peaks(conn, season_id), match_peaks(conn, season_id), floors or {}
    out = {}
    for cid in set(b) | set(m) | {k for k, v in f.items() if is_real_mr(v)}:
        floor = f.get(cid)
        r = _resolve(b.get(cid), m.get(cid), floor if is_real_mr(floor) else None)
        if r:
            out[cid] = r
    return out


def phase_peak(conn: sqlite3.Connection, season_id: int | None, character_id: int | None,
               current_mr: int | None = None, now: int | None = None) -> dict[str, Any] | None:
    """``{"peak_mr", "source"}`` for one phase and character, or None when nothing is known.

    ``current_mr`` only counts in the current phase.
    """
    if season_id is None or character_id is None:
        return None
    is_current = season_id == current_phase(conn, now or int(time.time()))
    floor = current_mr if is_current and is_real_mr(current_mr) else None
    return phase_peaks(conn, season_id, {character_id: floor}).get(character_id)
