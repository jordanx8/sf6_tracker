import json
import logging

import httpx
import pytest

from sf6_tracker.buckler import client as bc
from sf6_tracker.buckler.login import LoginCancelled, Session, load_session, save_session
from sf6_tracker.buckler.models import parse_battlelog, replay_to_battle, round_wins
from sf6_tracker.buckler.normalize import summarize_act_characters, summarize_play
from sf6_tracker.buckler.sync import (
    MAX_BACKOFF_SEC,
    SyncWorker,
    PEAK_REFRESH_SEC,
    capture_closed_phases,
    find_my_ranking,
    parse_highest,
    record_phase,
)
from sf6_tracker.codes import BATTLE_COLUMNS, RANDOM_PICK_COLUMNS
from sf6_tracker.db import open_store, phase_range
from sf6_tracker.events import EventBus
from sf6_tracker.logging_setup import redact, setup_logging
from sf6_tracker.paths import get_paths
from sf6_tracker.profiles import load_profile, save_profile
from sf6_tracker.settings import Settings

from .buckler_fakes import ME, FakeClient, broken, expired, log_page, play_props, replay
from .helpers import insert_battles, match

# ============================================================== 5.2 models / normalization


def test_parse_battlelog_tolerates_unknown_fields():
    page = log_page([replay(1)])
    page["brand_new_field"] = {"x": 1}
    page["replay_list"][0]["player1_info"]["new_stat"] = 5
    parsed = parse_battlelog(page)
    assert parsed.replay_list[0].replay_id == "BK000001"
    assert parsed.replay_list[0].player1_info.model_extra["new_stat"] == 5


def test_replay_normalized_to_user_side_1():
    row = replay_to_battle(parse_battlelog(log_page([replay(1)])).replay_list[0], ME)
    assert set(row) == set(BATTLE_COLUMNS) | set(RANDOM_PICK_COLUMNS)
    assert row["player1_random_pick"] == row["player2_random_pick"] == 0
    assert row["player1_short_id"] == ME and row["player1_side_id"] == 1
    assert row["player1_result"] == 1 and row["player2_result"] == 2
    assert row["player1_round_results"] == "[1, 1]" and row["player1_round_win_count"] == 2
    assert row["battle_type"] == 1 and row["player2_battle_input_type"] == 1


def test_replay_swapped_when_user_on_side_2():
    r = replay(2, me_side=2, my_rounds=(0, 5, 6), opp_rounds=(1, 0, 0))
    row = replay_to_battle(parse_battlelog(log_page([r])).replay_list[0], ME)
    assert row["player1_short_id"] == ME and row["player1_side_id"] == 2 and row["player2_side_id"] == 1
    assert row["player1_result"] == 1 and row["player1_round_win_count"] == 2


def test_replay_draw_matches_lpp6_convention():
    r = replay(3, my_rounds=(5, 0, 4), opp_rounds=(0, 5, 4))  # LPP6's real draw row
    row = replay_to_battle(parse_battlelog(log_page([r])).replay_list[0], ME)
    assert row["player1_result"] == 0 and row["player2_result"] == 0
    assert row["player1_round_win_count"] == row["player2_round_win_count"] == 2


@pytest.mark.parametrize("kw,mine,theirs", [
    ({"opp_random": True, "opp_char": 10}, (22, 0), (10, 1)),  # opponent picked Random, fought as KEN
    ({"my_random": True, "my_char": 2}, (2, 1), (7, 0)),       # user picked Random, fought as LUKE
    ({}, (22, 0), (7, 0)),                                     # normal picks
])
def test_replay_stores_character_played_and_random_pick(kw, mine, theirs):
    for side in (1, 2):
        row = replay_to_battle(parse_battlelog(log_page([replay(1, me_side=side, **kw)])).replay_list[0], ME)
        assert (row["player1_character_id"], row["player1_random_pick"]) == mine
        assert (row["player2_character_id"], row["player2_random_pick"]) == theirs


def test_replay_without_playing_character_keeps_the_pick():
    r = replay(1, opp_random=True)
    del r["player2_info"]["playing_character_id"]
    row = replay_to_battle(parse_battlelog(log_page([r])).replay_list[0], ME)
    assert (row["player2_character_id"], row["player2_random_pick"]) == (254, 1)


def test_replay_without_user_ignored():
    assert replay_to_battle(parse_battlelog(log_page([replay(1)])).replay_list[0], 42) is None


def test_round_wins():
    assert round_wins([1, 0, 6]) == 2 and round_wins([]) == 0


def test_summarize_real_play_payload():
    s = summarize_play(play_props())
    assert s["short_id"] == ME and s["fighter_id"] == "TestPlayer"
    assert s["favorite_character_id"] == 22
    assert s["favorite_character_league"]["master_rating"] == 1600
    assert set(s["play_counts"]) == {"rank", "casual", "hub", "custom"}
    assert s["play_counts"]["rank"] > 0
    assert "gauge_rate_sa_lv1" in s["battle_stats"]
    assert any(c["character_id"] == 22 for c in s["character_league"])
    assert s["current_season_id"] == 14


def test_summarize_play_missing_fields():
    s = summarize_play({})
    assert s["short_id"] is None and s["character_league"] == [] and s["play_counts"]["rank"] is None


def test_summarize_act_characters():
    out = summarize_act_characters(
        14,
        [{"character_id": 32, "league_info": {"master_rating": 1718, "league_point": 117534}},
         {"character_id": 1, "league_info": {"master_rating": 0}}],
        [{"character_id": 32, "battle_count": 233, "win_count": 134}, {"character_id": 13, "battle_count": 69,
                                                                       "win_count": 43},
         {"character_id": 253, "battle_count": 302, "win_count": 177}],
        [{"character_id": 32, "master_rating": 1740}],
    )
    assert [c["character_id"] for c in out] == [32, 13]  # unplayed character dropped, ordered by battles
    assert out[0]["max_master_rating"] == 1740 and out[0]["win_rate"] == 57.51


def test_find_my_ranking_uses_my_ranking_info():
    mrr = {"master_rating_ranking": {"my_ranking_info": {"order": 3600}, "total_count": 35378}}
    assert find_my_ranking(mrr, ME) == {"rank": 3600, "total": 35378}
    unranked = {"master_rating_ranking": {"my_ranking_info": {"order": 0}, "total_count": 4167}}
    assert find_my_ranking(unranked, ME) is None


def test_find_my_ranking():
    payload = {"a": [{"order": 1, "fighter_banner_info": {"personal_info": {"short_id": 5}}},
                     {"order": 167, "total_count": 1504, "fighter_banner_info": {"personal_info": {"short_id": ME}}}]}
    assert find_my_ranking(payload, ME) == {"rank": 167, "total": 1504}
    assert find_my_ranking(payload, 99) is None


# ============================================================== 5.3 build id / http client


def next_html(build_id: str) -> str:
    return f'<html><script id="__NEXT_DATA__" type="application/json">{json.dumps({"buildId": build_id})}</script>'


def test_extract_build_id():
    assert bc.extract_build_id(next_html("abc123")) == "abc123"
    with pytest.raises(bc.BucklerError):
        bc.extract_build_id("<html></html>")


def test_stale_build_id_reresolved_and_retried():
    served = {"build": "OLD"}
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.path)
        if "/_next/data/" in request.url.path:
            if f"/_next/data/{served['build']}/" not in request.url.path:
                return httpx.Response(404)
            return httpx.Response(200, json={"pageProps": {"ok": True}})
        return httpx.Response(200, text=next_html(served["build"]))

    c = bc.BucklerClient(transport=httpx.MockTransport(handler))
    assert c.play(ME) == {"ok": True}
    assert c.build_id == "OLD"
    served["build"] = "NEW"  # Capcom redeploys
    assert c.play(ME) == {"ok": True}
    assert c.build_id == "NEW"
    data_calls = [p for p in seen if "/_next/data/" in p]
    assert data_calls[-2].split("/")[5] == "OLD" and data_calls[-1].split("/")[5] == "NEW"


def test_persistent_404_reported():
    def handler(request):
        if "/_next/data/" in request.url.path:
            return httpx.Response(404)
        return httpx.Response(200, text=next_html("SAME"))

    c = bc.BucklerClient(transport=httpx.MockTransport(handler))
    with pytest.raises(bc.NotFound):
        c.play(ME)


# ============================================================== 5.5 session expiry


@pytest.mark.parametrize("response", [
    httpx.Response(302, headers={"location": "https://www.streetfighter.com/6/buckler/auth/loginep"}),
    httpx.Response(401),
    httpx.Response(403),
    httpx.Response(200, json={"pageProps": {"__N_REDIRECT": "/auth/loginep?redirect_url=/"}}),
])
def test_session_expiry_detected(response):
    def handler(request):
        if "/_next/data/" in request.url.path:
            return response
        return httpx.Response(200, text=next_html("B"))

    c = bc.BucklerClient(transport=httpx.MockTransport(handler))
    with pytest.raises(bc.SessionExpired):
        c.battlelog(ME)


# ============================================================== 5.6 sync worker


@pytest.fixture
def paths(tmp_path):
    return get_paths(tmp_path / "appdata")


@pytest.fixture
def store(paths):
    conn = open_store(paths.db)
    yield conn
    conn.close()


def make_worker(paths, fake: FakeClient, *, logged_in=True, login_fn=None, clock=None):
    if logged_in:
        save_session(paths, Session(cookies=[{"name": "c", "value": "v", "domain": ".streetfighter.com"}],
                                    user_agent="UA", short_id=ME, fighter_id="TestPlayer"))
    bus = EventBus()
    w = SyncWorker(paths, bus, Settings(paths.settings), client_factory=lambda s: fake,
                   login_fn=login_fn or (lambda p, prog: (_ for _ in ()).throw(LoginCancelled())),
                   **({"clock": clock} if clock else {}))
    return w, bus


def count(store):
    return store.execute("SELECT COUNT(*) FROM battle").fetchone()[0]


def test_first_cycle_backfills_every_type_then_polls_all(paths, store):
    fake = FakeClient({1: [replay(i) for i in range(3)], 3: [replay(10, battle_type=3)],
                       None: [replay(i) for i in range(3)]})
    w, bus = make_worker(paths, fake)
    assert w.tick(store) == 45
    assert count(store) == 4
    assert {c[1] for c in fake.calls if c[0] == "battlelog"} == {1, 2, 3, 4}
    assert store.execute("SELECT battle_type FROM battle WHERE replay_id='BK000010'").fetchone()[0] == 3
    assert store.execute("SELECT DISTINCT source FROM battle").fetchone()[0] == "buckler"
    assert w.status()["state"] == "idle" and w.status()["message"] == "Finish fetch"
    fake.calls.clear()
    w.tick(store)
    # Afterwards: Ranked every cycle plus one rotating type (Casual, Hub, Custom).
    assert [c for c in fake.calls if c[0] == "battlelog"] == [("battlelog", 1, 1), ("battlelog", 2, 1)]
    fake.calls.clear()
    w.tick(store)
    assert [c for c in fake.calls if c[0] == "battlelog"] == [("battlelog", 1, 1), ("battlelog", 3, 1)]


def test_new_match_stored_and_profiles_refreshed(paths, store):
    fake = FakeClient({1: [replay(1)]})
    w, bus = make_worker(paths, fake)
    w._backfilled = True
    w.tick(store)
    fake.logs[1].append(replay(2, opp=777))
    fake.calls.clear()
    w.tick(store)
    assert count(store) == 2
    assert ("play", ME) in fake.calls and ("play", 777) in fake.calls
    opp = load_profile(store, 777)
    assert opp["summary"]["fighter_id"] == "Opp777"
    assert opp["character_usage"][0]["character_id"] == 10
    mine = load_profile(store, ME)
    labels = {r["scope"]: (r["rank"], r["total"]) for r in mine["ranking"]}
    assert labels == {"region": (167, 1504), "character": (3602, 35348), "all": (75642, None)}
    assert ("ranking", "gouki", 186) in fake.calls and ("ranking", "gouki", None) in fake.calls
    assert bus.last["data_changed"]["data"]["added"] == 1


def test_duplicate_including_lpp6_import_not_stored_twice(paths, store):
    imported = match(0, ts=1_796_000_000, result=1)
    imported["replay_id"] = "BK000001"
    insert_battles(store, [imported], source="lpp6")
    fake = FakeClient({1: [replay(1)]})
    w, _ = make_worker(paths, fake)
    w._backfilled = True
    w.tick(store)
    assert count(store) == 1
    assert store.execute("SELECT source FROM battle").fetchone()[0] == "lpp6"
    assert w.status()["last_added"] == 0


def test_gap_backfill_pages_until_known(paths, store):
    old = [replay(i) for i in range(5)]
    fake = FakeClient({1: old}, page_size=10)
    w, _ = make_worker(paths, fake)
    w._backfilled = True
    w.tick(store)
    fake.logs[1] = old + [replay(i) for i in range(5, 30)]  # 25 new matches while app was closed
    fake.calls.clear()
    w.tick(store)
    assert count(store) == 30
    assert [c[2] for c in fake.calls if c[0] == "battlelog" and c[1] == 1] == [1, 2, 3]


def random_row(store, replay_id):
    return store.execute("SELECT player2_character_id, player2_random_pick FROM battle WHERE replay_id = ?",
                         (replay_id,)).fetchone()[:]


def store_as_lpp6_random(store, i):
    """A stored match that kept the Random id, as LPP6 or older versions stored it."""
    old = match(i, ts=1_796_000_000 + i * 300, result=1, opp_char=254)
    old["replay_id"] = f"BK{i:06d}"
    insert_battles(store, [old], source="lpp6")
    store.execute("UPDATE battle SET player2_random_pick = 1 WHERE replay_id = ?", (old["replay_id"],))


def test_first_cycle_repairs_stored_random_matches_from_any_page(paths, store):
    # 25 Rank matches on Buckler, all already stored; one deep on page 3 was stored with the Random id.
    log = [replay(i, opp_random=(i == 2), opp_char=10 if i == 2 else 7) for i in range(25)]
    insert_battles(store, [m for i in range(25) if i != 2 for m in [dict(match(i, ts=1, result=1), replay_id=f"BK{i:06d}")]])
    store_as_lpp6_random(store, 2)
    fake = FakeClient({1: log}, page_size=10)
    w, bus = make_worker(paths, fake)
    w.tick(store)
    assert random_row(store, "BK000002") == (10, 1)  # KEN now, still noted as a Random pick
    assert [c[2] for c in fake.calls if c[0] == "battlelog" and c[1] == 1] == [1, 2, 3]  # walked every page
    assert store.execute("SELECT 1 FROM maintenance WHERE name = 'random_repair'").fetchone()
    assert bus.last["data_changed"]["data"] == {"reason": "random_repair", "repaired": 1}


def test_repair_walk_runs_once_even_if_some_matches_stay_random(paths, store):
    store_as_lpp6_random(store, 99)  # older than anything Buckler still lists
    log = [replay(i) for i in range(25)]
    fake = FakeClient({1: log}, page_size=10)
    w, _ = make_worker(paths, fake)
    w.tick(store)
    assert random_row(store, "BK000099") == (254, 1)  # unrepairable: stays Random
    # A later app run (fresh worker) does not walk everything again.
    fake.calls.clear()
    w2, _ = make_worker(paths, fake)
    w2.tick(store)
    assert all(c[2] == 1 for c in fake.calls if c[0] == "battlelog")


def test_normal_cycle_still_stops_at_first_known_match(paths, store):
    log = [replay(i) for i in range(25)]
    fake = FakeClient({1: log}, page_size=10)
    w, _ = make_worker(paths, fake)
    w._backfilled = True
    insert_battles(store, [dict(match(i, ts=1, result=1), replay_id=f"BK{i:06d}") for i in range(25)])
    w.tick(store)
    assert [c[2] for c in fake.calls if c[0] == "battlelog"] == [1, 1]
    assert store.execute("SELECT COUNT(*) FROM maintenance").fetchone()[0] == 0


def test_new_random_match_is_stored_as_the_character_played(paths, store):
    fake = FakeClient({1: [replay(1, opp_random=True, opp_char=33)]})
    w, _ = make_worker(paths, fake)
    w.tick(store)
    assert random_row(store, "BK000001") == (33, 1)


def test_errors_back_off_and_recover(paths, store):
    fake = FakeClient({1: []})
    w, _ = make_worker(paths, fake)
    fake.fail = broken()
    delays = [w.tick(store) for _ in range(5)]
    assert delays == [90, 180, MAX_BACKOFF_SEC, MAX_BACKOFF_SEC, MAX_BACKOFF_SEC]
    assert w.status()["state"] == "error" and "500" in w.status()["last_error"]
    fake.fail = None
    assert w.tick(store) == 45
    assert w.status()["state"] == "idle" and w.status()["last_error"] is None


def test_network_error_reports_offline(paths, store):
    fake = FakeClient({1: []})
    w, _ = make_worker(paths, fake)
    fake.fail = httpx.ConnectError("no network")
    w.tick(store)
    assert w.status()["state"] == "offline"


def test_session_expiry_pauses_without_opening_login(paths, store):
    opened = []
    fake = FakeClient({1: []})
    w, _ = make_worker(paths, fake, login_fn=lambda p, prog: opened.append(1))
    fake.fail = expired()
    assert w.tick(store) is None
    st = w.status()
    assert st["state"] == "session_expired" and st["logged_in"] is False
    assert opened == []
    assert load_session(paths) is None
    assert w.tick(store) is None  # stays paused


def test_logged_out_waits_for_user(paths, store):
    fake = FakeClient()
    w, _ = make_worker(paths, fake, logged_in=False)
    assert w.status()["state"] == "logged_out"
    assert w.tick(store) is None and fake.calls == []


def test_login_success_starts_sync(paths, store):
    session = Session(cookies=[], user_agent="UA", short_id=ME, fighter_id="TestPlayer")
    w, _ = make_worker(paths, FakeClient(), logged_in=False, login_fn=lambda p, prog: session)
    w.start_login()
    w._login_thread.join(5)
    st = w.status()
    assert st["state"] == "idle" and st["logged_in"] and st["fighter_id"] == "TestPlayer"


def test_login_window_closed_early(paths, store):
    w, _ = make_worker(paths, FakeClient(), logged_in=False)
    w.start_login()
    w._login_thread.join(5)
    st = w.status()
    assert st["state"] == "logged_out" and "closed" in st["message"]


def test_session_file_round_trip(paths):
    s = Session(cookies=[{"name": "a", "value": "b"}], user_agent="UA", short_id=1, fighter_id="x")
    save_session(paths, s)
    assert load_session(paths).short_id == 1


# ============================================================== 5.7 phase rollover


def test_snapshot_captured_when_phase_ends(store):
    start14, end14 = phase_range(store, 14)
    summary = {"current_season_id": 14, "character_league": [
        {"character_id": 22, "is_played": True, "league_point": 373157, "master_rating": 1600}]}
    save_profile(store, ME, summary, now=end14 - 3600)
    previous = load_profile(store, ME)
    assert capture_closed_phases(store, ME, previous, now=end14 - 10) == []  # still running
    assert capture_closed_phases(store, ME, previous, now=end14 + 10) == [14]
    data = json.loads(store.execute("SELECT data FROM season_snapshot WHERE season_id=14").fetchone()[0])
    assert data["character_league_infos"][0]["league_info"]["league_point"] == 373157
    assert capture_closed_phases(store, ME, previous, now=end14 + 20) == []  # only once


def test_new_phase_from_buckler_becomes_selectable(store):
    _, end14 = phase_range(store, 14)
    record_phase(store, 15, now=end14 + 100)
    assert phase_range(store, 15)[0] == end14 + 1
    record_phase(store, 16, now=end14 + 10_000_000)
    s16 = phase_range(store, 16)[0]
    assert phase_range(store, 15)[1] == s16 - 1


def test_rollover_through_sync_cycle(paths, store):
    _, end14 = phase_range(store, 14)
    clock = {"t": end14 - 600}
    fake = FakeClient({1: [replay(1, ts=end14 - 900)]})
    w, _ = make_worker(paths, fake, clock=lambda: clock["t"])
    w._backfilled = True
    w.tick(store)
    assert store.execute("SELECT COUNT(*) FROM season_snapshot").fetchone()[0] == 0
    # Phase 15 begins; Buckler reports the new season after the next match.
    clock["t"] = end14 + 600
    p15 = play_props()
    p15["play"]["current_season_id"] = 15
    fake.play_overrides[ME] = p15
    fake.logs[1].append(replay(2, ts=end14 + 300))
    w.tick(store)
    assert store.execute("SELECT season_id FROM season_snapshot").fetchone()[0] == 14
    assert phase_range(store, 15) is not None


# ============================================================== phase peak MR (display-and-onboarding-polish 2.2)


def act_highest(peaks: dict[int, int]) -> dict:
    return {"league_infos": {}, "win_rates": {},
            "highest": {"character_league_infos": [
                {"character_id": c, "league_info": {"master_rating": mr}} for c, mr in peaks.items()]}}


def peaks(store, season):
    return {r[0]: (r[1], r[2]) for r in store.execute(
        "SELECT character_id, peak_mr, source FROM phase_peak WHERE season_id = ?", (season,))}


def act_calls(fake, season=None):
    return [c for c in fake.calls if c[0] == "act" and c[1] == ME and (season is None or c[2] == season)]


def test_parse_highest_skips_malformed_entries():
    assert parse_highest(None) == {}
    assert parse_highest("oops") == {}
    assert parse_highest({"character_league_infos": "nope"}) == {}
    assert parse_highest({"character_league_infos": [
        {"character_id": 22, "league_info": {"master_rating": 1742}},
        {"character_id": 253, "league_info": {"master_rating": 1800}},  # summary row
        {"character_id": 7, "league_info": {"master_rating": 0}},  # placeholder
        {"character_id": "x", "master_rating": 1500},
        {"character_id": 9, "highest_master_rating": 1610},
        "junk",
    ]}) == {22: 1742, 9: 1610}


def test_current_phase_peak_fetched_at_most_every_ten_minutes(paths, store):
    start14, end14 = phase_range(store, 14)
    clock = {"t": start14 + 86_400}
    fake = FakeClient({1: [replay(1, ts=start14 + 3600)]})
    fake.act_overrides[(ME, 14)] = act_highest({22: 1742})
    w, bus = make_worker(paths, fake, clock=lambda: clock["t"])
    w._backfilled = True
    w.tick(store)
    assert peaks(store, 14) == {22: (1742, "buckler")}
    assert len(act_calls(fake, 14)) == 1
    clock["t"] += PEAK_REFRESH_SEC - 1
    w.tick(store)
    assert len(act_calls(fake, 14)) == 1  # throttled
    fake.act_overrides[(ME, 14)] = act_highest({22: 1760})
    clock["t"] += 2
    w.tick(store)
    assert len(act_calls(fake, 14)) == 2
    assert peaks(store, 14) == {22: (1760, "buckler")}
    assert bus.last["data_changed"]["data"]["reason"] == "peaks"


def test_closed_phase_peak_fetched_once_and_never_overwritten(paths, store):
    start14, end14 = phase_range(store, 14)
    clock = {"t": end14 + 3600}
    p15 = play_props()
    p15["play"]["current_season_id"] = 15
    fake = FakeClient({1: [replay(1, ts=start14 + 3600)]})
    fake.play_overrides[ME] = p15
    fake.act_overrides[(ME, 14)] = act_highest({22: 1742})
    w, _ = make_worker(paths, fake, clock=lambda: clock["t"])
    w._backfilled = True
    w.tick(store)
    assert peaks(store, 14) == {22: (1742, "buckler")}
    # A later run (new worker) does not fetch phase 14 again, and its peak stays.
    fake.act_overrides[(ME, 14)] = act_highest({22: 1999})
    fake.calls.clear()
    w2, _ = make_worker(paths, fake, clock=lambda: clock["t"] + 7200)
    w2._backfilled = True
    w2.tick(store)
    assert act_calls(fake, 14) == []
    assert peaks(store, 14) == {22: (1742, "buckler")}


def test_peak_captured_while_running_is_finalised_after_the_phase_ends(paths, store):
    start14, end14 = phase_range(store, 14)
    clock = {"t": end14 - 3600}
    fake = FakeClient({1: [replay(1, ts=start14 + 3600)]})
    fake.act_overrides[(ME, 14)] = act_highest({22: 1700})
    w, _ = make_worker(paths, fake, clock=lambda: clock["t"])
    w._backfilled = True
    w.tick(store)
    assert peaks(store, 14) == {22: (1700, "buckler")}
    # Phase 15 begins; the closed phase gets one final fetch.
    clock["t"] = end14 + 3600
    p15 = play_props()
    p15["play"]["current_season_id"] = 15
    fake.play_overrides[ME] = p15
    fake.logs[1].append(replay(2, ts=end14 + 600))
    fake.act_overrides[(ME, 14)] = act_highest({22: 1725})
    w.tick(store)
    assert peaks(store, 14) == {22: (1725, "buckler")}


@pytest.mark.parametrize("payload", [
    {"league_infos": {}, "win_rates": {}},  # no highest at all
    {"highest": {"character_league_infos": [{"character_id": 22, "league_info": {"master_rating": 0}}]}},
    {"highest": "malformed"},
    "not even a dict",
    broken(),
])
def test_missing_or_malformed_highest_stores_nothing(paths, store, payload):
    start14, _ = phase_range(store, 14)
    fake = FakeClient({1: [replay(1, ts=start14 + 3600)]})
    fake.act_overrides[(ME, 14)] = payload
    w, _ = make_worker(paths, fake, clock=lambda: start14 + 86_400)
    w._backfilled = True
    assert w.tick(store) is not None
    assert w.status()["state"] == "idle"
    assert peaks(store, 14) == {}


# ============================================================== 5.8 logging


def test_redaction():
    assert "secret123" not in redact("Cookie: buckler_id=secret123; other=x")
    assert "abc" not in redact("GET https://x/?sid=1&session_token=abc")
    assert "tok" not in redact("Authorization: Bearer tok.en")
    assert "Slow response" in redact("Slow response (1.2s) from https://x/play.json")


def test_log_file_has_no_cookie_values(paths):
    handler = setup_logging(paths)
    try:
        logging.getLogger("sf6_tracker.test").warning("request failed, cookies: buckler_r_id=SECRETVALUE; x=1")
        handler.flush()
        text = (paths.logs / "app.log").read_text(encoding="utf-8")
        assert "SECRETVALUE" not in text and "request failed" in text
    finally:
        logging.getLogger().removeHandler(handler)
        handler.close()


# ============================================================== webview login helpers


def test_cookies_from_webview_keeps_only_streetfighter():
    from http.cookies import SimpleCookie

    from sf6_tracker.buckler.login import cookies_from_webview

    a = SimpleCookie()
    a["buckler_id"] = "abc"
    a["buckler_id"]["domain"] = ".streetfighter.com"
    a["buckler_id"]["path"] = "/"
    b = SimpleCookie()
    b["other"] = "x"
    b["other"]["domain"] = "auth.cid.capcom.com"
    assert cookies_from_webview([a, b]) == [{"name": "buckler_id", "value": "abc", "domain": ".streetfighter.com",
                                            "path": "/"}]


def test_parse_login_user():
    from sf6_tracker.buckler.login import parse_login_user

    assert parse_login_user('{"shortId": 5, "fighterId": "x"}') == {"shortId": 5, "fighterId": "x"}
    assert parse_login_user(None) is None
    assert parse_login_user('{"shortId": null}') is None
    assert parse_login_user("not json") is None
    import json as _j
    assert parse_login_user(_j.dumps(_j.dumps({"shortId": 7, "fighterId": "y"}))) == {"shortId": 7, "fighterId": "y"}
    assert parse_login_user({"short_id": 8, "fighter_id": "z"}) == {"shortId": 8, "fighterId": "z"}


def test_login_command_runs_login_subcommand(paths):
    from sf6_tracker.buckler.login import login_command

    cmd = login_command(paths)
    assert cmd[-1] == "login" and cmd[-2] == str(paths.root) and cmd[1:3] == ["-m", "sf6_tracker"]


def test_interactive_login_cancelled(paths, monkeypatch):
    import subprocess

    from sf6_tracker.buckler import login as lg

    monkeypatch.setattr(subprocess, "run", lambda *a, **k: subprocess.CompletedProcess(a, lg.EXIT_CANCELLED))
    with pytest.raises(lg.LoginCancelled):
        lg.interactive_login(paths)


def test_interactive_login_success(paths, monkeypatch):
    import subprocess

    from sf6_tracker.buckler import login as lg

    def fake_run(*a, **k):
        save_session(paths, Session(cookies=[], user_agent="UA", short_id=ME, fighter_id="TestPlayer"))
        return subprocess.CompletedProcess(a, lg.EXIT_OK)

    monkeypatch.setattr(subprocess, "run", fake_run)
    assert lg.interactive_login(paths).short_id == ME


# ============================================================== real (scrubbed) Buckler payloads, captured 2026-12-01


def _fixture(name):
    from .buckler_fakes import FIXTURES

    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("name,battle_type", [("battlelog_rank", 1), ("battlelog_custom", 4)])
def test_real_battlelog_pages_parse(name, battle_type):
    page = parse_battlelog(_fixture(name))
    assert len(page.replay_list) == 10 and page.total_page >= 1
    rows = [replay_to_battle(r, ME) for r in page.replay_list]
    assert all(r is not None and set(r) == set(BATTLE_COLUMNS) | set(RANDOM_PICK_COLUMNS) for r in rows)
    for r in rows:
        assert r["player1_short_id"] == ME and r["battle_type"] == battle_type
        assert r["player1_home_id"] is not None and r["player2_home_id"] is not None
        assert r["player1_result"] in (0, 1, 2)
        assert r["player1_round_win_count"] == round_wins(json.loads(r["player1_round_results"]))
    assert {r["player1_side_id"] for r in rows} <= {1, 2}


def test_real_act_payload():
    from sf6_tracker.buckler.sync import _list

    act = _fixture("act")
    usage = summarize_act_characters(14, _list(act["league_infos"]), _list(act["win_rates"]), _list(act["highest"]))
    assert usage and all(0 < u["character_id"] < 250 for u in usage)
    top = usage[0]
    assert top["battle_count"] > 0 and top["master_rating"] and top["max_master_rating"] >= top["master_rating"]


def test_real_ranking_payload():
    assert find_my_ranking(_fixture("ranking_region"), ME) == {"rank": 167, "total": 1506}
