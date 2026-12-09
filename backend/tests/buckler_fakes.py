"""Builders for Buckler-shaped payloads and a fake client for sync tests."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

from sf6_tracker.buckler.client import BucklerError, SessionExpired

FIXTURES = Path(__file__).parent / "fixtures" / "buckler"
ME = 1000000001


def play_props() -> dict[str, Any]:
    return json.loads((FIXTURES / "play.json").read_text(encoding="utf-8"))["pageProps"]


def replay(i: int, *, me_side: int = 1, my_rounds=(1, 1), opp_rounds=(0, 0), opp: int = 2000000000 + 1,
           ts: int = 1_796_000_000, battle_type: int = 1, my_char: int = 22, opp_char: int = 7,
           my_random: bool = False, opp_random: bool = False) -> dict:
    """A Buckler replay. ``*_random`` makes that player pick Random (id 254) and fight as ``*_char``."""
    me = {
        "player": {"fighter_id": "TestPlayer", "short_id": ME, "platform_id": 2, "home_id": 186},
        "character_id": 254 if my_random else my_char, "playing_character_id": my_char, "battle_input_type": 0, "league_point": 373000 + i, "league_rank": 36,
        "master_league": 40, "master_rating": 1600 + i, "master_rating_ranking": 75000, "round_results": list(my_rounds),
    }
    them = {
        "player": {"fighter_id": f"Opp{opp}", "short_id": opp, "platform_id": 1, "home_id": 186},
        "character_id": 254 if opp_random else opp_char, "playing_character_id": opp_char, "battle_input_type": 1, "league_point": 80000, "league_rank": 36,
        "master_league": 36, "master_rating": 1590, "master_rating_ranking": 80000, "round_results": list(opp_rounds),
    }
    p1, p2 = (me, them) if me_side == 1 else (them, me)
    return {
        "battle_version": 20005000, "replay_battle_type": battle_type, "replay_battle_sub_type": 1,
        "replay_id": f"BK{i:06d}", "uploaded_at": ts + i * 300, "views": 0,
        "player1_info": p1, "player2_info": p2,
    }


def log_page(replays: list[dict], page: int = 1, total_page: int = 1) -> dict:
    return {"replay_list": replays, "current_page": page, "total_page": total_page, "sid": ME}


class FakeClient:
    """Stands in for BucklerClient. Pages are newest-first like Buckler's."""

    def __init__(self, logs: dict[int | None, list[dict]] | None = None, page_size: int = 10):
        self.logs = logs or {}
        self.page_size = page_size
        self.calls: list[tuple] = []
        self.fail: Exception | None = None
        self.play_overrides: dict[int, dict] = {}
        self.act_overrides: dict[tuple[int, int], Any] = {}  # (short_id, season) -> payload or exception

    def _maybe_fail(self):
        if self.fail:
            raise self.fail

    def battlelog(self, short_id, battle_type=1, page=1):
        self.calls.append(("battlelog", battle_type, page))
        self._maybe_fail()
        items = sorted(self.logs.get(battle_type, []), key=lambda r: -r["uploaded_at"])
        total = max(1, -(-len(items) // self.page_size))
        chunk = items[(page - 1) * self.page_size: page * self.page_size]
        return log_page(chunk, page, total)

    def play(self, short_id):
        self.calls.append(("play", short_id))
        self._maybe_fail()
        if short_id in self.play_overrides:
            return copy.deepcopy(self.play_overrides[short_id])
        props = play_props()
        if short_id != ME:
            props["fighter_banner_info"]["personal_info"]["short_id"] = short_id
            props["fighter_banner_info"]["personal_info"]["fighter_id"] = f"Opp{short_id}"
        return props

    def act_data(self, short_id, season_id):
        self.calls.append(("act", short_id, season_id))
        if (short_id, season_id) in self.act_overrides:
            v = self.act_overrides[(short_id, season_id)]
            if isinstance(v, Exception):
                raise v
            return copy.deepcopy(v)
        return {
            "league_infos": {"character_league_infos": [
                {"character_id": 10, "league_info": {"master_rating": 1700, "league_point": 30000}}]},
            "win_rates": {"character_win_rates": [{"character_id": 10, "battle_count": 9, "win_count": 6}]},
            "highest": {"character_league_infos": [{"character_id": 10, "league_info": {"master_rating": 1750}}]},
        }

    def friends(self, page=1):
        self.calls.append(("friends", page))
        self._maybe_fail()
        return json.loads((FIXTURES / "friend.json").read_text(encoding="utf-8"))["pageProps"]

    def master_ranking(self, character_tool_name=None, home_id=None):
        self.calls.append(("ranking", character_tool_name, home_id))
        mine = {"order": 167 if home_id else 3602, "character_id": 22}
        return {"master_rating_ranking": {"my_ranking_info": mine, "ranking_fighter_list": [],
                                          "total_count": 1504 if home_id else 35348}}

    def close(self):
        pass


def expired() -> SessionExpired:
    return SessionExpired("expired")


def broken() -> BucklerError:
    return BucklerError("HTTP 500")
