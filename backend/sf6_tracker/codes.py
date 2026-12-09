"""Code tables for values stored in the battle data (from Buckler / LPP6)."""

from __future__ import annotations

from enum import IntEnum

# The 33 columns of LPP6's battle table, in order. These are copied verbatim
# on import and verified field by field.
BATTLE_COLUMNS: tuple[str, ...] = (
    "battle_version", "battle_sub_type", "battle_type", "replay_id", "uploaded_at",
    "player1_battle_input_type", "player1_character_id", "player1_home_id",
    "player1_league_point", "player1_league_rank", "player1_master_league",
    "player1_master_rating", "player1_master_rating_ranking", "player1_round_results",
    "player1_round_win_count", "player1_fighter_id", "player1_short_id", "player1_side_id",
    "player1_result",
    "player2_battle_input_type", "player2_character_id", "player2_home_id",
    "player2_league_point", "player2_league_rank", "player2_master_league",
    "player2_master_rating", "player2_master_rating_ranking", "player2_round_results",
    "player2_round_win_count", "player2_fighter_id", "player2_short_id", "player2_side_id",
    "player2_result",
)


# Added by sf6_tracker after the LPP6 columns: 1 when that player picked Random on character select.
RANDOM_PICK_COLUMNS: tuple[str, ...] = ("player1_random_pick", "player2_random_pick")

# Buckler's character id for a Random pick on character select.
RANDOM_CHARACTER_ID = 254


class BattleType(IntEnum):
    RANK = 1
    CASUAL = 2
    HUB = 3
    CUSTOM = 4


BATTLE_TYPE_LABELS = {
    BattleType.RANK: "Rank Match",
    BattleType.CASUAL: "Casual Match",
    BattleType.HUB: "Battle Hub",
    BattleType.CUSTOM: "Custom Room",
}


class Result(IntEnum):
    DRAW = 0
    WIN = 1
    LOSE = 2


class InputType(IntEnum):
    CLASSIC = 0
    MODERN = 1


def battle_type_label(value: int | None) -> str:
    try:
        return BATTLE_TYPE_LABELS[BattleType(value)]
    except (ValueError, TypeError):
        return f"Type {value}"


def result_label(value: int | None) -> str:
    try:
        return Result(value).name
    except (ValueError, TypeError):
        return "UNKNOWN"


def input_type_label(value: int | None) -> str:
    try:
        return InputType(value).name
    except (ValueError, TypeError):
        return "UNKNOWN"


def is_real_lp(value: int | None) -> bool:
    """League points of -1 (unranked / in placement) are placeholders."""
    return value is not None and value >= 0


def is_real_mr(value: int | None) -> bool:
    """Master Rating of 0 (not yet Master) or -1 is a placeholder."""
    return value is not None and value > 0
