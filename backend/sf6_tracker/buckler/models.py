"""Typed views of Buckler payloads.

Every model ignores-but-keeps unknown fields (``extra="allow"``) so a Buckler
change that adds or renames fields degrades gracefully. The raw JSON is kept
wherever we store data, so nothing is lost if parsing is incomplete.
"""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from ..codes import BATTLE_COLUMNS, RANDOM_CHARACTER_ID, RANDOM_PICK_COLUMNS, Result


class _Lenient(BaseModel):
    model_config = ConfigDict(extra="allow", populate_by_name=True)


class PlayerIdentity(_Lenient):
    fighter_id: str | None = None
    short_id: int | None = None
    platform_id: int | None = None
    platform_name: str | None = None
    home_id: int | None = None


class ReplayPlayer(_Lenient):
    player: PlayerIdentity = Field(default_factory=PlayerIdentity)
    home_id: int | None = None
    character_id: int | None = None
    playing_character_id: int | None = None
    character_name: str | None = None
    battle_input_type: int | None = None
    league_point: int | None = None
    league_rank: int | None = None
    master_league: int | None = None
    master_rating: int | None = None
    master_rating_ranking: int | None = None
    round_results: list[int] = Field(default_factory=list)


class Replay(_Lenient):
    replay_id: str
    uploaded_at: int
    battle_version: int | None = None
    replay_battle_type: int | None = None
    replay_battle_sub_type: int | None = None
    player1_info: ReplayPlayer
    player2_info: ReplayPlayer


class BattleLogPage(_Lenient):
    replay_list: list[Replay] = Field(default_factory=list)
    current_page: int | None = None
    total_page: int | None = None
    sid: int | None = None


class LoginUser(_Lenient):
    short_id: int | None = Field(default=None, alias="shortId")
    fighter_id: str | None = Field(default=None, alias="fighterId")


def login_user(page_props: dict[str, Any]) -> LoginUser | None:
    lu = (page_props.get("common") or {}).get("loginUser")
    return LoginUser.model_validate(lu) if isinstance(lu, dict) and lu.get("shortId") else None


def parse_battlelog(page_props: dict[str, Any]) -> BattleLogPage:
    return BattleLogPage.model_validate(page_props)


# ----------------------------------------------------------------------------- normalization


def round_wins(results: list[int]) -> int:
    """Rounds won: any non-zero entry (the value is the round finish type)."""
    return sum(1 for r in results if r != 0)


def replay_to_battle(replay: Replay, me_short_id: int) -> dict[str, Any] | None:
    """Convert to the 33-column LPP6 battle shape with player1 = the user, plus the Random-pick flags.

    Each player's character is the one actually played; ``playerN_random_pick`` is 1 when they
    picked Random on character select (buckler-sync "Character actually played").

    Matches the conventions in the imported LPP6 data:
    - round_win_count = number of non-zero round results
    - result = 1 win / 2 lose / 0 draw by comparing round wins
    - side_id = the side the player was actually on (1 or 2)
    - round_results stored as JSON text like "[1, 0, 1]"
    Returns None if the user is not one of the two players.
    """
    p1, p2 = replay.player1_info, replay.player2_info
    if p1.player.short_id == me_short_id:
        me, opp, my_side, opp_side = p1, p2, 1, 2
    elif p2.player.short_id == me_short_id:
        me, opp, my_side, opp_side = p2, p1, 2, 1
    else:
        return None

    my_wins, opp_wins = round_wins(me.round_results), round_wins(opp.round_results)
    if my_wins > opp_wins:
        my_res, opp_res = Result.WIN, Result.LOSE
    elif opp_wins > my_wins:
        my_res, opp_res = Result.LOSE, Result.WIN
    else:
        my_res = opp_res = Result.DRAW

    def side(prefix: str, pl: ReplayPlayer, side_id: int, result: int) -> dict[str, Any]:
        # The fighter actually played; character_id is the character-select pick (254 = Random).
        played = pl.playing_character_id
        char = played if played is not None and played != RANDOM_CHARACTER_ID else pl.character_id
        if char is None:
            char = played
        return {
            f"{prefix}_random_pick": 1 if pl.character_id == RANDOM_CHARACTER_ID else 0,
            f"{prefix}_battle_input_type": pl.battle_input_type,
            f"{prefix}_character_id": char,
            f"{prefix}_home_id": pl.home_id if pl.home_id is not None else pl.player.home_id,
            f"{prefix}_league_point": pl.league_point,
            f"{prefix}_league_rank": pl.league_rank,
            f"{prefix}_master_league": pl.master_league,
            f"{prefix}_master_rating": pl.master_rating,
            f"{prefix}_master_rating_ranking": pl.master_rating_ranking,
            f"{prefix}_round_results": json.dumps(pl.round_results),
            f"{prefix}_round_win_count": round_wins(pl.round_results),
            f"{prefix}_fighter_id": pl.player.fighter_id,
            f"{prefix}_short_id": pl.player.short_id,
            f"{prefix}_side_id": side_id,
            f"{prefix}_result": int(result),
        }

    row = {
        "battle_version": replay.battle_version,
        "battle_sub_type": replay.replay_battle_sub_type,
        "battle_type": replay.replay_battle_type,
        "replay_id": replay.replay_id,
        "uploaded_at": replay.uploaded_at,
        **side("player1", me, my_side, my_res),
        **side("player2", opp, opp_side, opp_res),
    }
    assert set(row) == set(BATTLE_COLUMNS) | set(RANDOM_PICK_COLUMNS)
    return row
