import json
import os
import sqlite3
import time
from pathlib import Path

import pytest

from sf6_tracker import lpp6_import as li
from sf6_tracker.codes import BATTLE_COLUMNS
from sf6_tracker.db import open_store

from .lpp6_fixture import (
    LPP6_ACT_SQL,
    LPP6_BATTLE_SQL,
    add_battles,
    build_lpp6,
    default_battles,
    make_battle,
)

REAL_LPP6 = Path(os.environ.get("USERPROFILE", "")) / "OneDrive" / "Desktop" / "lpp6" / "user"


@pytest.fixture
def lpp6(tmp_path):
    return build_lpp6(tmp_path / "lpp6")


@pytest.fixture
def store(tmp_path):
    conn = open_store(tmp_path / "store.db")
    yield conn
    conn.close()


@pytest.fixture
def backups(tmp_path):
    d = tmp_path / "backups"
    d.mkdir()
    return d


def snapshot_folder(folder: Path) -> dict:
    return {
        p.relative_to(folder).as_posix(): (p.stat().st_size, p.stat().st_mtime_ns, li.sha256_file(p))
        for p in sorted(folder.rglob("*"))
        if p.is_file()
    }


# ---------------------------------------------------------------- 3.1 fixtures


def test_fixture_schema_matches_lpp6(lpp6):
    user = lpp6 / "user"
    b = sqlite3.connect(user / "lpp_4000000001.db")
    assert b.execute("SELECT sql FROM sqlite_master WHERE name='battle'").fetchone()[0] == LPP6_BATTLE_SQL
    a = sqlite3.connect(user / "act_data.db")
    assert a.execute("SELECT sql FROM sqlite_master WHERE name='closed_act_data'").fetchone()[0] == LPP6_ACT_SQL
    rows = b.execute("SELECT battle_type, player1_result, player1_league_point, player2_battle_input_type FROM battle").fetchall()
    assert {r[0] for r in rows} == {1, 2, 3, 4}
    assert {r[1] for r in rows} == {0, 1, 2}
    assert -1 in {r[2] for r in rows}
    assert {r[3] for r in rows} == {0, 1}


@pytest.mark.skipif(not REAL_LPP6.is_dir(), reason="real LPP6 install not present")
def test_fixture_schema_matches_real_install():
    real_battle = next(REAL_LPP6.glob("lpp_*.db"))
    conn = sqlite3.connect(f"file:{real_battle.as_posix()}?mode=ro", uri=True)
    real_sql = conn.execute("SELECT sql FROM sqlite_master WHERE name='battle'").fetchone()[0]
    conn.close()
    assert " ".join(real_sql.split()) == LPP6_BATTLE_SQL
    conn = sqlite3.connect(f"file:{(REAL_LPP6 / 'act_data.db').as_posix()}?mode=ro", uri=True)
    real_act = conn.execute("SELECT sql FROM sqlite_master WHERE name='closed_act_data'").fetchone()[0]
    conn.close()
    assert " ".join(real_act.split()) == LPP6_ACT_SQL


# ---------------------------------------------------------------- 3.2 backup


def test_backup_manifest_matches(lpp6, backups):
    src = li.validate_source(lpp6)
    dest = li.backup(src, backups)
    manifest = json.loads((dest / "MANIFEST.json").read_text())
    names = {f["path"] for f in manifest["files"]}
    assert names == {"lpp_4000000001.db", "act_data.db", "battle_count.json", "overlay_design.json"}
    for f in manifest["files"]:
        assert li.sha256_file(dest / f["path"]) == f["sha256"]
        assert li.sha256_file(lpp6 / "user" / f["path"]) == f["sha256"]
    li.verify_manifest(dest)


def test_backup_failure_aborts_without_import(lpp6, backups, store, monkeypatch):
    def boom(src, dst):
        raise OSError("disk full")

    monkeypatch.setattr(li.shutil, "copy2", boom)
    with pytest.raises(li.Lpp6ImportError, match="disk full"):
        li.run_import(store, lpp6, backups)
    assert store.execute("SELECT COUNT(*) FROM battle").fetchone()[0] == 0
    assert list(backups.iterdir()) == []  # partial backup removed
    log = store.execute("SELECT status FROM import_log").fetchone()
    assert log["status"] == "failed"


def test_backup_retries_when_source_changes(lpp6, backups, monkeypatch):
    calls = {"n": 0}
    real = li.sha256_file

    def flaky(path):
        calls["n"] += 1
        if calls["n"] == 2:  # source hash "after" differs on the first attempt
            return "changed"
        return real(path)

    monkeypatch.setattr(li, "sha256_file", flaky)
    monkeypatch.setattr(li.time, "sleep", lambda s: None)
    dest = li.backup(li.validate_source(lpp6), backups)
    assert (dest / "MANIFEST.json").exists()


def test_corrupt_manifest_detected(lpp6, backups, store):
    dest = li.backup(li.validate_source(lpp6), backups)
    (dest / "battle_count.json").write_text("tampered")
    with pytest.raises(li.Lpp6ImportError, match="manifest"):
        li.import_backup(store, dest)


def test_import_from_a_backup_folder(lpp6, backups, tmp_path):
    first = open_store(tmp_path / "a.db")
    li.run_import(first, lpp6, backups)
    backup_dir = next(backups.iterdir())
    second = open_store(tmp_path / "b.db")
    s = li.run_import(second, backup_dir, backups)
    assert s.battles_added == 40
    newest = Path(s.backup_path)
    assert (newest / "SOURCE_MANIFEST.json").exists()
    li.verify_manifest(newest)


# ---------------------------------------------------------------- 3.3 validation


def test_validate_accepts_install_or_user_folder(lpp6):
    a = li.validate_source(lpp6)
    b = li.validate_source(lpp6 / "user")
    assert a.battle_db == b.battle_db
    assert a.short_id == 4000000001
    assert a.snapshot_db is not None


def test_validate_missing_folder(tmp_path):
    with pytest.raises(li.Lpp6ImportError, match="not found"):
        li.validate_source(tmp_path / "nope")


def test_validate_wrong_folder_names_expected_file(tmp_path):
    (tmp_path / "user").mkdir()
    with pytest.raises(li.Lpp6ImportError, match=r"lpp_<your id>\.db"):
        li.validate_source(tmp_path)


def test_validate_wrong_shape(tmp_path):
    (tmp_path / "user").mkdir()
    conn = sqlite3.connect(tmp_path / "user" / "lpp_1.db")
    conn.execute("CREATE TABLE battle (foo)")
    conn.close()
    with pytest.raises(li.Lpp6ImportError, match="does not look like"):
        li.validate_source(tmp_path)


def test_validate_not_sqlite(tmp_path):
    (tmp_path / "user").mkdir()
    (tmp_path / "user" / "lpp_1.db").write_text("not a database")
    with pytest.raises(li.Lpp6ImportError, match="not a readable"):
        li.validate_source(tmp_path)


def test_default_lpp6_dir(tmp_path, monkeypatch):
    from sf6_tracker.paths import default_lpp6_dir

    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    assert default_lpp6_dir() is None
    (tmp_path / "OneDrive" / "Desktop" / "lpp6" / "user").mkdir(parents=True)
    assert default_lpp6_dir() == tmp_path / "OneDrive" / "Desktop" / "lpp6"


# ---------------------------------------------------------------- 3.4 / 3.5 import


def test_import_lossless(lpp6, backups, store):
    summary = li.run_import(store, lpp6, backups)
    assert summary.battles_in_source == 40
    assert summary.battles_added == 40
    assert summary.battles_skipped == 0
    src = sqlite3.connect(lpp6 / "user" / "lpp_4000000001.db")
    cols = ", ".join(BATTLE_COLUMNS)
    expected = sorted(src.execute(f"SELECT {cols} FROM battle").fetchall())
    got = sorted(tuple(r) for r in store.execute(f"SELECT {cols} FROM battle"))
    assert got == expected
    assert {r[0] for r in store.execute("SELECT DISTINCT source FROM battle")} == {"lpp6"}
    # placeholder preserved
    assert store.execute("SELECT player1_league_point FROM battle WHERE replay_id='RPL000006'").fetchone()[0] == -1


def test_import_summary_totals(lpp6, backups, store):
    battles = default_battles()
    s = li.run_import(store, lpp6, backups)
    assert s.wins == sum(1 for b in battles if b["player1_result"] == 1)
    assert s.losses == sum(1 for b in battles if b["player1_result"] == 2)
    assert s.draws == 1
    assert s.first_match_at == min(b["uploaded_at"] for b in battles)
    assert s.last_match_at == max(b["uploaded_at"] for b in battles)
    assert "Verification:      passed" in s.describe()


def test_import_flags_random_picks(tmp_path, backups, store):
    battles = [make_battle(i) for i in range(3)]
    battles[1]["player2_character_id"] = 254  # LPP6 kept the Random pick, not the fighter played
    battles[2]["player1_character_id"] = 254
    li.run_import(store, build_lpp6(tmp_path / "lpp6r", battles=battles), backups)
    flags = {r[0]: (r[1], r[2], r[3]) for r in store.execute(
        "SELECT replay_id, player1_random_pick, player2_random_pick, player2_character_id FROM battle")}
    assert flags[battles[1]["replay_id"]] == (0, 1, 254)  # flagged; the real character is unknown
    assert flags[battles[2]["replay_id"]][:2] == (1, 0)
    assert flags[battles[0]["replay_id"]][:2] == (0, 0)


def test_second_import_adds_nothing(lpp6, backups, store):
    li.run_import(store, lpp6, backups)
    s2 = li.run_import(store, lpp6, backups)
    assert s2.battles_added == 0
    assert s2.battles_skipped == 40
    assert s2.snapshots_added == 0
    assert store.execute("SELECT COUNT(*) FROM battle").fetchone()[0] == 40
    assert store.execute("SELECT COUNT(*) FROM season_snapshot").fetchone()[0] == 4


def test_reimport_picks_up_newer_matches(lpp6, backups, store):
    li.run_import(store, lpp6, backups)
    add_battles(lpp6, [make_battle(100), make_battle(101)])
    s2 = li.run_import(store, lpp6, backups)
    assert s2.battles_added == 2
    assert store.execute("SELECT COUNT(*) FROM battle").fetchone()[0] == 42


def test_existing_synced_match_kept(lpp6, backups, store):
    synced = make_battle(0, player2_fighter_id="RenamedSince")
    cols = list(BATTLE_COLUMNS) + ["source", "ingested_at"]
    store.execute(
        f"INSERT INTO battle({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
        [synced[c] for c in BATTLE_COLUMNS] + ["buckler", 1],
    )
    s = li.run_import(store, lpp6, backups)
    assert s.battles_added == 39
    row = store.execute("SELECT source, player2_fighter_id FROM battle WHERE replay_id='RPL000000'").fetchone()
    assert (row["source"], row["player2_fighter_id"]) == ("buckler", "RenamedSince")


def test_snapshots_imported(lpp6, backups, store):
    s = li.run_import(store, lpp6, backups)
    assert s.snapshots_in_source == 4 and s.snapshots_added == 4
    src = sqlite3.connect(lpp6 / "user" / "act_data.db")
    for season_id, data in src.execute("SELECT season_id, act_data FROM closed_act_data"):
        row = store.execute("SELECT data, source FROM season_snapshot WHERE season_id=?", (season_id,)).fetchone()
        assert row["data"] == data and row["source"] == "lpp6"


def test_import_without_snapshot_db(lpp6, backups, store):
    (lpp6 / "user" / "act_data.db").unlink()
    s = li.run_import(store, lpp6, backups)
    assert s.snapshots_in_source == 0 and s.battles_added == 40


# ---------------------------------------------------------------- 3.6 verification


def test_verification_failure_rolls_back(lpp6, backups, store, monkeypatch):
    real = li._insert_battles

    def tamper(conn, rows, ts):
        n = real(conn, rows, ts)
        conn.execute("UPDATE battle SET player2_master_rating = 9999 WHERE replay_id = 'RPL000010'")
        return n

    monkeypatch.setattr(li, "_insert_battles", tamper)
    with pytest.raises(li.VerificationError, match="player2_master_rating"):
        li.run_import(store, lpp6, backups)
    assert store.execute("SELECT COUNT(*) FROM battle").fetchone()[0] == 0
    assert store.execute("SELECT COUNT(*) FROM season_snapshot").fetchone()[0] == 0


def test_verification_catches_type_change(lpp6, backups, store, monkeypatch):
    real = li._insert_battles

    def tamper(conn, rows, ts):
        n = real(conn, rows, ts)
        conn.execute("UPDATE battle SET player1_fighter_id = 123 WHERE replay_id = 'RPL000003'")
        return n

    monkeypatch.setattr(li, "_insert_battles", tamper)
    with pytest.raises(li.VerificationError):
        li.run_import(store, lpp6, backups)


def test_verification_catches_missing_row(lpp6, backups, store, monkeypatch):
    real = li._insert_battles

    def tamper(conn, rows, ts):
        n = real(conn, rows, ts)
        conn.execute("DELETE FROM battle WHERE replay_id = 'RPL000020'")
        return n

    monkeypatch.setattr(li, "_insert_battles", tamper)
    with pytest.raises(li.VerificationError, match="missing"):
        li.run_import(store, lpp6, backups)
    assert store.execute("SELECT COUNT(*) FROM battle").fetchone()[0] == 0


# ---------------------------------------------------------------- 3.7 source untouched


def test_source_folder_unchanged(lpp6, backups, store):
    before = snapshot_folder(lpp6)
    time.sleep(0.01)
    li.run_import(store, lpp6, backups)
    li.run_import(store, lpp6, backups)
    assert snapshot_folder(lpp6) == before
