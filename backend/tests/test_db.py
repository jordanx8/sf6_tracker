import sqlite3
import time

import pytest

from sf6_tracker import codes
from sf6_tracker.db import current_phase, migrate, open_store, phase_for, phase_range


@pytest.fixture
def store(tmp_path):
    conn = open_store(tmp_path / "t.db")
    yield conn
    conn.close()


def battle_row(replay_id="R1", **over):
    row = {c: 0 for c in codes.BATTLE_COLUMNS}
    row.update(replay_id=replay_id, uploaded_at=1_700_000_000, player1_round_results="[1, 1]",
               player2_round_results="[0, 0]", player1_fighter_id="me", player2_fighter_id="them")
    row.update(over)
    return row


def insert(conn, row, source="buckler"):
    cols = list(codes.BATTLE_COLUMNS) + ["source", "ingested_at"]
    vals = [row[c] for c in codes.BATTLE_COLUMNS] + [source, int(time.time())]
    conn.execute(f"INSERT INTO battle({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", vals)


def test_migrations_apply_once(tmp_path):
    conn = open_store(tmp_path / "t.db")
    n = conn.execute("SELECT COUNT(*) FROM schema_version").fetchone()[0]
    assert n >= 2
    assert migrate(conn) == []  # no-op on rerun
    assert conn.execute("SELECT COUNT(*) FROM schema_version").fetchone()[0] == n


def test_phase_peak_migration_upgrades_a_030_store(tmp_path, monkeypatch):
    """A 0.3.0 database (schema 1, with data) gains phase_peak and keeps its data."""
    from sf6_tracker import db as dbmod

    only_first = [m for m in dbmod._migrations() if m[0] == 1]
    monkeypatch.setattr(dbmod, "_migrations", lambda: only_first)
    conn = open_store(tmp_path / "old.db")
    insert(conn, battle_row("OLD1", player1_master_rating=1650))
    assert conn.execute("SELECT name FROM sqlite_master WHERE name='phase_peak'").fetchone() is None
    conn.close()
    monkeypatch.undo()

    conn = open_store(tmp_path / "old.db")
    assert conn.execute("SELECT MAX(version) FROM schema_version").fetchone()[0] >= 2
    assert conn.execute("SELECT player1_master_rating FROM battle WHERE replay_id='OLD1'").fetchone()[0] == 1650
    conn.execute("INSERT INTO phase_peak VALUES (14, 22, 1700, 'buckler', 1)")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO phase_peak VALUES (14, 23, 1700, 'guess', 1)")
    conn.close()


def test_random_pick_migration_flags_stored_random_matches(tmp_path, monkeypatch):
    """Upgrading to schema 3 flags matches stored with the Random id (254) and keeps the rest unflagged."""
    from sf6_tracker import db as dbmod

    before = [m for m in dbmod._migrations() if m[0] <= 2]
    monkeypatch.setattr(dbmod, "_migrations", lambda: before)
    conn = open_store(tmp_path / "old.db")
    insert(conn, battle_row("RND_OPP", player2_character_id=254))
    insert(conn, battle_row("RND_ME", player1_character_id=254))
    insert(conn, battle_row("NORMAL", player2_character_id=7))
    conn.close()
    monkeypatch.undo()

    conn = open_store(tmp_path / "old.db")
    flags = {r[0]: (r[1], r[2]) for r in conn.execute(
        "SELECT replay_id, player1_random_pick, player2_random_pick FROM battle")}
    assert flags == {"RND_OPP": (0, 1), "RND_ME": (1, 0), "NORMAL": (0, 0)}
    assert conn.execute("SELECT COUNT(*) FROM maintenance").fetchone()[0] == 0
    conn.close()


def test_battle_has_all_lpp6_columns(store):
    cols = [r[1] for r in store.execute("PRAGMA table_info(battle)")]
    assert tuple(cols[:33]) == codes.BATTLE_COLUMNS
    assert cols[33:] == ["source", "ingested_at", "player1_random_pick", "player2_random_pick"]


def test_duplicate_replay_id_rejected(store):
    insert(store, battle_row("DUP"))
    with pytest.raises(sqlite3.IntegrityError):
        insert(store, battle_row("DUP"))


def test_phases_seeded_and_mapped(store):
    ids = [r[0] for r in store.execute("SELECT phase_id FROM phase ORDER BY phase_id")]
    assert ids == list(range(0, 15))
    start, end = phase_range(store, 13)
    assert phase_for(store, start) == 13
    assert phase_for(store, end) == 13
    assert phase_for(store, end + 1) == 14
    assert current_phase(store, 1_796_000_000) == 14  # 2026-11


def test_characters_seeded(store):
    row = store.execute("SELECT name FROM character WHERE character_id = 22").fetchone()
    assert row["name"] == "AKUMA"
    assert store.execute("SELECT COUNT(*) FROM character").fetchone()[0] >= 30


def test_code_labels():
    assert codes.battle_type_label(1) == "Rank Match"
    assert codes.battle_type_label(3) == "Battle Hub"
    assert codes.battle_type_label(4) == "Custom Room"
    assert codes.battle_type_label(9) == "Type 9"
    assert codes.result_label(0) == "DRAW"
    assert codes.result_label(1) == "WIN"
    assert codes.result_label(2) == "LOSE"
    assert codes.input_type_label(1) == "MODERN"
    assert not codes.is_real_lp(-1) and codes.is_real_lp(0)
    assert not codes.is_real_mr(0) and codes.is_real_mr(1500)
