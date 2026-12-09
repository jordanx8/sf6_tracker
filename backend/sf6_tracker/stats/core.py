"""Shared statistics helpers.

Definitions (match LPP6's displayed figures):
- win rate = wins / (wins + losses); draws are excluded. ``None`` if no decided matches.
- streaks are runs of consecutive wins or losses in time order; a draw ends a streak.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from typing import Any

from ..codes import Result


def win_rate(wins: int, losses: int) -> float | None:
    decided = wins + losses
    return round(100.0 * wins / decided, 2) if decided else None


def record(results: Iterable[int]) -> dict[str, Any]:
    wins = losses = draws = 0
    for r in results:
        if r == Result.WIN:
            wins += 1
        elif r == Result.LOSE:
            losses += 1
        else:
            draws += 1
    return {
        "matches": wins + losses + draws,
        "wins": wins,
        "losses": losses,
        "draws": draws,
        "win_rate": win_rate(wins, losses),
    }


def max_streaks(results_in_time_order: Sequence[int]) -> dict[str, int]:
    best_w = best_l = cur_w = cur_l = 0
    for r in results_in_time_order:
        if r == Result.WIN:
            cur_w += 1
            cur_l = 0
        elif r == Result.LOSE:
            cur_l += 1
            cur_w = 0
        else:
            cur_w = cur_l = 0
        best_w = max(best_w, cur_w)
        best_l = max(best_l, cur_l)
    return {"max_win_streak": best_w, "max_lose_streak": best_l}


def battle_dict(row) -> dict[str, Any]:
    """The API shape of one battle, from the user's point of view."""
    return {
        "replay_id": row["replay_id"],
        "uploaded_at": row["uploaded_at"],
        "battle_type": row["battle_type"],
        "result": row["player1_result"],
        "my_character_id": row["player1_character_id"],
        "my_input_type": row["player1_battle_input_type"],
        "my_lp": row["player1_league_point"],
        "my_mr": row["player1_master_rating"],
        "my_rounds": row["player1_round_results"],
        "my_round_wins": row["player1_round_win_count"],
        "opponent_name": row["player2_fighter_id"],
        "opponent_short_id": row["player2_short_id"],
        "opponent_character_id": row["player2_character_id"],
        "opponent_input_type": row["player2_battle_input_type"],
        "opponent_lp": row["player2_league_point"],
        "opponent_mr": row["player2_master_rating"],
        "opponent_league_rank": row["player2_league_rank"],
        "opponent_round_wins": row["player2_round_win_count"],
        "my_random_pick": bool(row["player1_random_pick"]),
        "opponent_random_pick": bool(row["player2_random_pick"]),
    }
