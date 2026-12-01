from __future__ import annotations

from sf6_tracker.codes import BATTLE_COLUMNS

from .lpp6_fixture import make_battle


def insert_battles(conn, battles: list[dict], source: str = "buckler") -> None:
    cols = list(BATTLE_COLUMNS) + ["source", "ingested_at"]
    sql = f"INSERT INTO battle({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})"
    for b in battles:
        conn.execute(sql, [b[c] for c in BATTLE_COLUMNS] + [source, 1])


def match(i: int, *, ts: int, result: int, opp: int = 1, my_char: int = 22, opp_char: int = 7,
          battle_type: int = 1, lp: int = 1000, mr: int = 1500, opp_input: int = 0, league: int = 36,
          opp_name: str | None = None) -> dict:
    """A battle with explicit fields for hand-computed expectations."""
    return make_battle(
        i,
        replay_id=f"M{i:05d}",
        uploaded_at=ts,
        player1_result=result,
        player2_result={1: 2, 2: 1, 0: 0}[result],
        player2_short_id=opp,
        player2_fighter_id=opp_name or f"Opp{opp}",
        player1_character_id=my_char,
        player2_character_id=opp_char,
        battle_type=battle_type,
        player1_league_point=lp,
        player1_master_rating=mr,
        player2_battle_input_type=opp_input,
        player2_league_rank=league,
    )
