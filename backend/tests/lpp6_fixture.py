"""Synthetic LPP6-shaped data for tests (never real user data).

The CREATE TABLE statements are copied exactly from LPP6 3.1.0.4's databases.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from sf6_tracker.codes import BATTLE_COLUMNS

LPP6_BATTLE_SQL = "CREATE TABLE battle (" + ", ".join(BATTLE_COLUMNS) + ")"
LPP6_ACT_SQL = (
    "CREATE TABLE closed_act_data (id INTEGER PRIMARY KEY AUTOINCREMENT, season_id INTEGER NOT NULL, "
    "type_id INTEGER NOT NULL, mode_id INTEGER NOT NULL, act_data TEXT NOT NULL, "
    "created_at DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE(season_id, type_id, mode_id))"
)

ME = 4000000001
BASE_TS = 1_790_000_000  # inside phase 13


def make_battle(i: int, **over) -> dict:
    """A plausible battle; player1 is always the user."""
    result = 1 if i % 3 else 2
    row = {
        "battle_version": 20005000,
        "battle_sub_type": 1,
        "battle_type": (i % 4) + 1,  # every battle type
        "replay_id": f"RPL{i:06d}",
        "uploaded_at": BASE_TS + i * 600,
        "player1_battle_input_type": 0,
        "player1_character_id": 22 if i % 5 else 34,
        "player1_home_id": 186,
        "player1_league_point": 20000 + i * 10,
        "player1_league_rank": 36,
        "player1_master_league": 36,
        "player1_master_rating": 1500 + i,
        "player1_master_rating_ranking": 80000 - i,
        "player1_round_results": "[1, 1]" if result == 1 else "[0, 0]",
        "player1_round_win_count": 2 if result == 1 else 0,
        "player1_fighter_id": "TestPlayer",
        "player1_short_id": ME,
        "player1_side_id": 1,
        "player1_result": result,
        "player2_battle_input_type": i % 2,  # Classic and Modern
        "player2_character_id": (i % 7) + 1,
        "player2_home_id": 186,
        "player2_league_point": 15000 + i,
        "player2_league_rank": 36,
        "player2_master_league": 36,
        "player2_master_rating": 1490 + i,
        "player2_master_rating_ranking": 81000 - i,
        "player2_round_results": "[0, 0]" if result == 1 else "[1, 1]",
        "player2_round_win_count": 0 if result == 1 else 2,
        "player2_fighter_id": f"Opp{i // 3}",  # consecutive sets of 3
        "player2_short_id": 3000000000 + i // 3,
        "player2_side_id": 2,
        "player2_result": 2 if result == 1 else 1,
    }
    row.update(over)
    return row


def default_battles(n: int = 40) -> list[dict]:
    rows = [make_battle(i) for i in range(n)]
    rows[5].update(player1_result=0, player2_result=0, player1_round_results="[1, 0, 4]")  # draw
    rows[6].update(player1_league_point=-1)  # placement placeholder
    rows[7].update(player1_master_rating=0)  # not yet Master
    return rows


def default_snapshots() -> list[dict]:
    return [
        {
            "season_id": s,
            "type_id": 1,
            "mode_id": 0,
            "act_data": json.dumps(
                {"character_league_infos": [{"character_id": 22, "is_played": True,
                                             "league_info": {"league_point": 1000 * s, "master_rating": 1500 + s}}]}
            ),
        }
        for s in range(0, 4)
    ]


def build_lpp6(root: Path, battles: list[dict] | None = None, snapshots: list[dict] | None = None,
               short_id: int = ME) -> Path:
    """Create ``root/user`` like an LPP6 install. Returns the install folder."""
    user = root / "user"
    user.mkdir(parents=True, exist_ok=True)
    battles = default_battles() if battles is None else battles
    snapshots = default_snapshots() if snapshots is None else snapshots

    conn = sqlite3.connect(user / f"lpp_{short_id}.db")
    conn.execute(LPP6_BATTLE_SQL)
    conn.executemany(
        f"INSERT INTO battle VALUES ({', '.join('?' * len(BATTLE_COLUMNS))})",
        [tuple(b[c] for c in BATTLE_COLUMNS) for b in battles],
    )
    conn.commit()
    conn.close()

    conn = sqlite3.connect(user / "act_data.db")
    conn.execute(LPP6_ACT_SQL)
    conn.executemany(
        "INSERT INTO closed_act_data(season_id, type_id, mode_id, act_data) VALUES (?, ?, ?, ?)",
        [(s["season_id"], s["type_id"], s["mode_id"], s["act_data"]) for s in snapshots],
    )
    conn.commit()
    conn.close()

    (user / "battle_count.json").write_text(json.dumps({"id": short_id, "rank": 1}), encoding="utf-8")
    (user / "overlay_design.json").write_text(json.dumps({"setting_list": []}), encoding="utf-8")
    return root


def add_battles(root: Path, battles: list[dict], short_id: int = ME) -> None:
    conn = sqlite3.connect(root / "user" / f"lpp_{short_id}.db")
    conn.executemany(
        f"INSERT INTO battle VALUES ({', '.join('?' * len(BATTLE_COLUMNS))})",
        [tuple(b[c] for c in BATTLE_COLUMNS) for b in battles],
    )
    conn.commit()
    conn.close()
