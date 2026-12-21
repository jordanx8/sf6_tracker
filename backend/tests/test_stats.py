from datetime import UTC, datetime

import pytest

from sf6_tracker.db import open_store, phase_range
from sf6_tracker.profiles import save_profile
from sf6_tracker.stats import monitor as mon
from sf6_tracker.stats import seasons, winrates
from sf6_tracker.stats.battlelog import ViewMode, battle_log
from sf6_tracker.stats.core import max_streaks, record, win_rate
from sf6_tracker.stats.filters import Filters, select_battles
from sf6_tracker.stats.peaks import phase_peak
from sf6_tracker.stats.points import PointType, point_history

from .helpers import insert_battles, match

W, L, D = 1, 2, 0


@pytest.fixture
def conn(tmp_path):
    c = open_store(tmp_path / "s.db")
    yield c
    c.close()


def ts_utc(y, mo, d, h=12, mi=0):
    return int(datetime(y, mo, d, h, mi, tzinfo=UTC).timestamp())


# ---------------------------------------------------------------- core definitions


def test_win_rate_excludes_draws():
    assert win_rate(354, 353) == 50.07  # LPP6 Phase 13 Rank Match figure
    assert win_rate(0, 0) is None
    assert record([W, L, D, W]) == {"matches": 4, "wins": 2, "losses": 1, "draws": 1, "win_rate": 66.67}


def test_streaks_broken_by_draw():
    assert max_streaks([W, W, L, L, L, W]) == {"max_win_streak": 2, "max_lose_streak": 3}
    assert max_streaks([W, W, D, W]) == {"max_win_streak": 2, "max_lose_streak": 0}
    assert max_streaks([]) == {"max_win_streak": 0, "max_lose_streak": 0}


# ---------------------------------------------------------------- 4.2 filters


@pytest.fixture
def mixed(conn):
    p13 = phase_range(conn, 13)[0] + 3600
    p14 = phase_range(conn, 14)[0] + 3600
    rows = [
        match(0, ts=p13, result=W, my_char=22, opp_char=7, battle_type=1, opp_input=0, opp=10, opp_name="LilyUziVert"),
        match(1, ts=p13 + 60, result=L, my_char=22, opp_char=10, battle_type=1, opp_input=1, opp=11),
        match(2, ts=p13 + 120, result=W, my_char=34, opp_char=7, battle_type=3, opp_input=0, opp=12),
        match(3, ts=p14, result=L, my_char=22, opp_char=7, battle_type=1, opp_input=1, opp=10, opp_name="LilyUziVert"),
        match(4, ts=p14 + 60, result=D, my_char=34, opp_char=12, battle_type=4, opp_input=0, opp=13, opp_name="50%_off"),
    ]
    insert_battles(conn, rows)
    return rows


def ids(conn, f):
    return [r["replay_id"] for r in select_battles(conn, f)]


def test_filter_each_field(conn, mixed):
    assert len(ids(conn, Filters())) == 5
    assert ids(conn, Filters(my_character=34)) == ["M00002", "M00004"]
    assert ids(conn, Filters(opponent_characters=[7])) == ["M00000", "M00002", "M00003"]
    assert ids(conn, Filters(opponent_characters=[10, 12])) == ["M00001", "M00004"]
    assert ids(conn, Filters(phase=13)) == ["M00000", "M00001", "M00002"]
    assert ids(conn, Filters(phase=99)) == []
    assert ids(conn, Filters(battle_type=1)) == ["M00000", "M00001", "M00003"]
    assert ids(conn, Filters(opponent_input_types=[1])) == ["M00001", "M00003"]
    assert ids(conn, Filters(opponent_short_id=10)) == ["M00000", "M00003"]
    p14 = phase_range(conn, 14)[0]
    assert ids(conn, Filters(date_from=p14)) == ["M00003", "M00004"]
    assert ids(conn, Filters(date_to=p14)) == ["M00000", "M00001", "M00002"]


def test_filter_combined(conn, mixed):
    f = Filters(my_character=22, phase=13, battle_type=1, opponent_input_types=[0])
    assert ids(conn, f) == ["M00000"]


def test_search_case_insensitive_and_literal(conn, mixed):
    assert ids(conn, Filters(search="lily")) == ["M00000", "M00003"]
    assert ids(conn, Filters(search="50%")) == ["M00004"]  # % is literal, not a wildcard
    assert ids(conn, Filters(search="_")) == ["M00004"]


# ---------------------------------------------------------------- 4.3 battle log


def test_battle_log_matches_newest_first_with_draw(conn, mixed):
    out = battle_log(conn, Filters(), ViewMode.MATCHES)
    assert [i["replay_id"] for i in out["items"]] == ["M00004", "M00003", "M00002", "M00001", "M00000"]
    assert out["items"][0]["result"] == D
    assert out["summary"] == {"matches": 5, "wins": 2, "losses": 2, "draws": 1, "win_rate": 50.0}


def test_battle_log_reports_random_picks(conn):
    insert_battles(conn, [match(0, ts=1_796_000_000, result=1, opp_char=10), match(1, ts=1_796_000_300, result=2)])
    conn.execute("UPDATE battle SET player2_random_pick = 1 WHERE replay_id = 'M00000'")
    items = {i["replay_id"]: i for i in battle_log(conn, Filters(), ViewMode.MATCHES)["items"]}
    assert (items["M00000"]["opponent_character_id"], items["M00000"]["opponent_random_pick"]) == (10, True)
    assert items["M00001"]["opponent_random_pick"] is False
    assert items["M00000"]["my_random_pick"] is False


def test_battle_log_pagination(conn, mixed):
    out = battle_log(conn, Filters(), ViewMode.MATCHES, page=1, page_size=2)
    assert out["total_items"] == 5
    assert [i["replay_id"] for i in out["items"]] == ["M00002", "M00001"]


def test_consecutive_set_spec_example(conn):
    # Same opponent three times in a row: 1 win, 2 losses -> one LOSE set.
    rows = [
        match(0, ts=1000, result=W, opp=5),
        match(1, ts=1100, result=L, opp=5),
        match(2, ts=1200, result=L, opp=5),
        match(3, ts=1300, result=W, opp=6),
        match(4, ts=1400, result=W, opp=5),  # same opponent again, but not consecutive
    ]
    insert_battles(conn, rows)
    out = battle_log(conn, Filters(), ViewMode.SETS)
    assert out["total_items"] == 3
    oldest = out["items"][-1]
    assert (oldest["result"], oldest["total_battles"], oldest["wins"], oldest["losses"]) == (L, 3, 1, 2)
    assert out["group_summary"]["matches"] == 3
    assert out["group_summary"]["wins"] == 2


def test_tied_set_is_draw(conn):
    insert_battles(conn, [match(0, ts=1, result=W, opp=5), match(1, ts=2, result=L, opp=5)])
    out = battle_log(conn, Filters(), ViewMode.SETS)
    assert out["items"][0]["result"] == D
    assert out["group_summary"]["win_rate"] is None


def test_by_opponent(conn):
    rows = [match(0, ts=1, result=W, opp=5), match(1, ts=2, result=W, opp=6), match(2, ts=3, result=L, opp=5)]
    insert_battles(conn, rows)
    out = battle_log(conn, Filters(), ViewMode.OPPONENTS)
    by = {i["opponent_short_id"]: i for i in out["items"]}
    assert (by[5]["total_battles"], by[5]["wins"], by[5]["losses"]) == (2, 1, 1)
    assert by[6]["total_battles"] == 1


# ---------------------------------------------------------------- 4.4 win rates


def test_by_opponent_character(conn, mixed):
    out = winrates.by_opponent_character(conn, Filters())
    assert out[0] == {"character_id": 7, "matches": 3, "wins": 2, "losses": 1, "draws": 0, "win_rate": 66.67}


def test_by_league(conn):
    insert_battles(conn, [match(0, ts=1, result=W, league=30), match(1, ts=2, result=L, league=36),
                          match(2, ts=3, result=W, league=36)])
    out = winrates.by_league(conn, Filters())
    assert [(x["league_rank"], x["matches"]) for x in out] == [(30, 1), (36, 2)]


def test_daily_trend_and_hours_local_time(conn):
    insert_battles(conn, [
        match(0, ts=ts_utc(2026, 11, 1, 23, 30), result=W),
        match(1, ts=ts_utc(2026, 11, 2, 0, 30), result=L),
        match(2, ts=ts_utc(2026, 11, 2, 1, 0), result=L),
    ])
    trend = winrates.daily_trend(conn, Filters(), tz=UTC)
    assert [(t["date"], t["wins"], t["losses"]) for t in trend] == [("2026-11-01", 1, 0), ("2026-11-02", 0, 2)]
    assert trend[-1]["cumulative_win_rate"] == 33.33
    hours = winrates.by_hour(conn, Filters(), tz=UTC)
    assert [(h["hour"], h["matches"]) for h in hours] == [(0, 1), (1, 1), (23, 1)]


def test_matchup_grid(conn, mixed):
    grid = winrates.matchup_grid(conn, Filters())
    pair = next(p for p in grid["pairs"] if p["my_character_id"] == 22 and p["opponent_character_id"] == 7)
    assert (pair["matches"], pair["wins"], pair["losses"]) == (2, 1, 1)
    ctrl = next(p for p in grid["by_control"] if p["my_character_id"] == 22 and p["opponent_input_type"] == 1)
    assert ctrl["matches"] == 2


# ---------------------------------------------------------------- 4.5 points


def test_points_exclude_placement(conn):
    insert_battles(conn, [
        match(0, ts=100, result=W, lp=-1, mr=0),
        match(1, ts=200, result=W, lp=-1, mr=0),
        match(2, ts=300, result=W, lp=19000, mr=0),
        match(3, ts=400, result=L, lp=19448, mr=1500),
        match(4, ts=500, result=L, lp=19263, mr=1490),
    ])
    out = point_history(conn, Filters(), PointType.LP)
    assert [p["value"] for p in out["series"]] == [19000, 19448, 19263]
    s = out["stats"]
    assert s["current"] == 19263 and s["change"] == 263
    assert s["min"] == {"value": 19000, "at": 300}
    assert s["max"] == {"value": 19448, "at": 400}
    assert s["avg"] == round((19000 + 19448 + 19263) / 3)
    assert out["summary"]["matches"] == 5  # placement matches still counted
    assert out["streaks"] == {"max_win_streak": 3, "max_lose_streak": 2}  # placement wins count too
    mr = point_history(conn, Filters(), PointType.MR)
    assert [p["value"] for p in mr["series"]] == [1500, 1490]


def test_points_empty(conn):
    out = point_history(conn, Filters(my_character=1), PointType.MR)
    assert out["series"] == [] and out["stats"]["current"] is None
    assert out["streaks"] == {"max_win_streak": 0, "max_lose_streak": 0}


# ---------------------------------------------------------------- 4.6 monitor


def test_monitor_session_and_head_to_head(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [
        # before the session
        match(0, ts=p, result=W, opp=77, mr=1600, lp=5000),
        match(1, ts=p + 10, result=L, opp=77, mr=1590, lp=4900),
        # session
        match(2, ts=p + 1000, result=W, opp=5, mr=1600, lp=5000),
        match(3, ts=p + 1100, result=W, opp=6, mr=1610, lp=5100),
        match(4, ts=p + 1200, result=L, opp=6, mr=1602, lp=5050),
        match(5, ts=p + 1300, result=L, opp=6, mr=1595, lp=5000),
        match(6, ts=p + 1400, result=W, opp=77, mr=1619, lp=5200, opp_char=10, opp_name="Opponent_A"),
        match(7, ts=p + 1500, result=W, opp=8, battle_type=3, mr=1619, lp=5200, opp_char=1),  # hub
    ])
    save_profile(conn, 77, {"fighter_id": "Opponent_A", "play_counts": {"rank": 10}},
                 extra={"character_usage": [{"season_id": 14, "character_id": 10, "battle_count": 5}]})
    m = mon.monitor(conn, session_start=p + 1000, battle_type=1, now=p + 2000)
    assert m["phase"] == 14
    assert m["session"] == {"matches": 5, "wins": 3, "losses": 2, "draws": 0, "win_rate": 60.0,
                            "max_win_streak": 2, "max_lose_streak": 2}
    # The session's first match records the points at session start; the match
    # before it recorded 1590 before its result was applied.
    assert m["me"]["mr"] == 1619 and m["me"]["start_mr"] == 1600 and m["me"]["mr_delta"] == 19
    assert m["me"]["lp_delta"] == 200
    # No matches yet this session: no change.
    m = mon.monitor(conn, session_start=p + 5000, battle_type=1, now=p + 6000)
    assert m["me"]["mr_delta"] == 0 and m["me"]["lp_delta"] == 0
    # Latest overall match is the hub match; opponent panel follows the latest match.
    assert m["opponent"]["short_id"] == 8
    assert [r["replay_id"] for r in m["recent"]][:2] == ["M00006", "M00005"]  # rank only


def test_monitor_prefers_fresh_profile_points(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [match(0, ts=p, result=W, mr=1592, lp=373107)])
    me = conn.execute("SELECT player1_short_id FROM battle").fetchone()[0]
    summary = {"character_league": [{"character_id": 22, "league_point": 373157, "master_rating": 1600}]}
    save_profile(conn, me, summary, now=p - 100)  # older than the match: ignored
    assert mon.monitor(conn, session_start=p - 1, now=p + 50)["me"]["mr"] == 1592
    save_profile(conn, me, summary, now=p + 30)  # fetched after the match
    m = mon.monitor(conn, session_start=p - 1, now=p + 50)
    assert (m["me"]["mr"], m["me"]["lp"]) == (1600, 373157)


def recent_by_id(m):
    return {b["replay_id"]: b for b in m["recent"]}


def test_monitor_running_set_score(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [
        match(0, ts=p, result=W, opp=5),
        match(1, ts=p + 100, result=L, opp=9),   # DaneBR: lose, win, draw, win
        match(2, ts=p + 200, result=W, opp=9),
        match(3, ts=p + 300, result=D, opp=9),
        match(4, ts=p + 400, result=W, opp=9),
        match(5, ts=p + 500, result=L, opp=5),   # a new set against an earlier opponent
    ])
    r = recent_by_id(mon.monitor(conn, session_start=p, now=p + 600))
    assert [(r[f"M{i:05d}"]["set_wins"], r[f"M{i:05d}"]["set_losses"]) for i in range(6)] == [
        (1, 0), (0, 1), (1, 1), (1, 1), (2, 1), (0, 1)]


def test_monitor_set_cut_off_by_the_recent_list_counts_from_its_start(conn):
    p = phase_range(conn, 14)[0] + 10_000
    opps = [100 + i for i in range(mon.RECENT_LIMIT + 4)]
    opps[2:6] = [7, 7, 7, 7]  # a four-match set, all won, straddling the 30-row cut
    insert_battles(conn, [match(i, ts=p + i * 100, result=W, opp=o) for i, o in enumerate(opps)])
    r = recent_by_id(mon.monitor(conn, session_start=p, now=p + 10**5))
    assert "M00003" not in r and (r["M00004"]["set_wins"], r["M00005"]["set_wins"]) == (3, 4)


def test_monitor_point_change_per_ranked_match(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [
        match(0, ts=p, result=W, my_char=27, mr=1500, lp=18900),
        match(1, ts=p + 100, result=L, my_char=27, mr=1512, lp=18987),
        match(2, ts=p + 150, result=W, my_char=2, mr=1700, lp=25000),   # another character in between
        match(3, ts=p + 200, result=W, my_char=27, mr=1498, lp=18950),
        match(4, ts=p + 250, result=W, my_char=27, battle_type=2, mr=9999, lp=99999),  # Casual: not used
    ])
    m = mon.monitor(conn, session_start=p, now=p + 300, battle_type=None)
    r = recent_by_id(m)
    assert (r["M00000"]["mr_change"], r["M00000"]["lp_change"]) == (12, 87)
    assert (r["M00001"]["mr_change"], r["M00001"]["lp_change"]) == (-14, -37)
    # Latest Rank match of each character: unknown until a profile fetched after it.
    assert (r["M00003"]["mr_change"], r["M00002"]["mr_change"]) == (None, None)
    assert (r["M00004"]["mr_change"], r["M00004"]["lp_change"]) == (None, None)  # not a Rank match


def test_monitor_latest_point_change_from_a_fresh_profile(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [match(0, ts=p, result=W, my_char=27, mr=1498, lp=18950)])
    me = conn.execute("SELECT player1_short_id FROM battle").fetchone()[0]
    summary = {"character_league": [{"character_id": 27, "league_point": 19030, "master_rating": 1515}]}
    save_profile(conn, me, summary, now=p - 50)  # fetched before the match: ignored
    assert recent_by_id(mon.monitor(conn, session_start=p, now=p + 100))["M00000"]["mr_change"] is None
    save_profile(conn, me, summary, now=p + 60)
    b = recent_by_id(mon.monitor(conn, session_start=p, now=p + 100))["M00000"]
    assert (b["mr_change"], b["lp_change"]) == (17, 80)


def test_monitor_point_change_blank_across_phases_and_for_placeholders(conn):
    end13 = phase_range(conn, 13)[1]
    insert_battles(conn, [
        match(0, ts=end13 - 500, result=W, mr=1600, lp=20000),   # last Phase 13 match
        match(1, ts=end13 + 500, result=W, mr=1500, lp=-1),       # Phase 14, placement LP
        match(2, ts=end13 + 900, result=L, mr=1516, lp=600),
    ])
    r = recent_by_id(mon.monitor(conn, session_start=end13, now=end13 + 1000))
    assert (r["M00000"]["mr_change"], r["M00000"]["lp_change"]) == (None, None)  # next one is another phase
    assert (r["M00001"]["mr_change"], r["M00001"]["lp_change"]) == (16, None)   # placement LP: no LP change


def test_monitor_opponent_record_and_matchup(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [
        match(0, ts=p - 10**7, result=W, opp=77, opp_char=10),  # older phase, counts for head-to-head
        match(1, ts=p, result=L, opp=77, opp_char=10),
        match(2, ts=p + 10, result=W, opp=77, opp_char=10, opp_name="Opponent_A"),
    ])
    save_profile(conn, 77, {"fighter_id": "Opponent_A"}, extra={"character_usage": [{"character_id": 10}]})
    m = mon.monitor(conn, session_start=p + 5, now=p + 20)
    o = m["opponent"]
    assert o["name"] == "Opponent_A"
    assert (o["head_to_head"]["wins"], o["head_to_head"]["losses"]) == (2, 1)
    assert o["character_usage"] == [{"character_id": 10}]
    assert (m["matchup"]["opponent_character_id"], m["matchup"]["matches"]) == (10, 2)
    assert m["vs_all"]["matches"] == 2


def test_monitor_empty_store(conn):
    m = mon.monitor(conn, session_start=0)
    assert m["opponent"] is None and m["session"]["matches"] == 0


# ---------------------------------------------------------------- 4.7 seasons


def test_seasons(conn):
    import json

    conn.execute(
        "INSERT INTO season_snapshot VALUES (13, 1, 0, ?, 'lpp6', NULL, 1)",
        (json.dumps({"character_league_infos": [
            {"character_id": 32, "is_played": True, "league_info": {"league_point": 102366, "master_rating": 1807}},
            {"character_id": 1, "is_played": False, "league_info": {"league_point": -1}},
            {"character_id": 254, "is_played": True, "league_info": {"league_point": -1, "league_rank": 39}},
        ]}),),
    )
    p13 = phase_range(conn, 13)[0] + 100
    insert_battles(conn, [match(0, ts=p13, result=W, my_char=32), match(1, ts=p13 + 1, result=L, my_char=32,
                                                                         battle_type=3)])
    now = phase_range(conn, 14)[0] + 100
    ph = seasons.phases(conn, now=now)
    assert ph["current"] == 14
    p = {x["phase_id"]: x for x in ph["phases"]}
    assert p[13]["closed"] and p[13]["has_snapshot"] and not p[14]["closed"]
    d = seasons.phase_detail(conn, 13)
    assert [s["character_id"] for s in d["snapshot"]] == [32]
    assert d["totals"]["matches"] == 2
    assert [b["battle_type"] for b in d["by_battle_type"]] == [1, 3]
    assert d["by_character"][0]["character_id"] == 32


# ---------------------------------------------------------------- phase peak MR (display-and-onboarding-polish 2.3)


def put_peak(conn, season, char, mr, captured_at=1):
    conn.execute("INSERT INTO phase_peak VALUES (?, ?, ?, 'buckler', ?)", (season, char, mr, captured_at))


def test_peak_prefers_buckler(conn):
    p = phase_range(conn, 13)[0] + 100
    insert_battles(conn, [match(0, ts=p, result=W, mr=1700)])
    put_peak(conn, 13, 22, 1740)
    assert phase_peak(conn, 13, 22) == {"peak_mr": 1740, "source": "buckler"}


def test_peak_falls_back_to_matches_ignoring_placeholders(conn):
    s, e = phase_range(conn, 13)
    insert_battles(conn, [
        match(0, ts=s + 100, result=W, mr=1610),
        match(1, ts=s + 200, result=W, mr=1630),
        match(2, ts=s + 300, result=L, mr=0),  # placeholder
        match(3, ts=s + 400, result=W, mr=1999, battle_type=3),  # not Ranked
        match(4, ts=e + 100, result=W, mr=1900),  # next phase
        match(5, ts=s + 500, result=W, mr=1800, my_char=10),  # other character
    ])
    assert phase_peak(conn, 13, 22) == {"peak_mr": 1630, "source": "matches"}
    assert phase_peak(conn, 13, 10) == {"peak_mr": 1800, "source": "matches"}


def test_peak_unknown(conn):
    assert phase_peak(conn, 13, 22) is None
    assert phase_peak(conn, None, 22) is None and phase_peak(conn, 13, None) is None


def test_current_phase_peak_raised_to_current_mr(conn):
    s14 = phase_range(conn, 14)[0]
    now = s14 + 10_000
    put_peak(conn, 14, 22, 1642)
    assert phase_peak(conn, 14, 22, current_mr=1619, now=now) == {"peak_mr": 1642, "source": "buckler"}
    assert phase_peak(conn, 14, 22, current_mr=1650, now=now) == {"peak_mr": 1650, "source": "buckler"}
    # Only the current phase is raised.
    put_peak(conn, 13, 22, 1700)
    assert phase_peak(conn, 13, 22, current_mr=1800, now=now)["peak_mr"] == 1700
    # No peak yet at all: the current MR is the peak so far.
    assert phase_peak(conn, 14, 10, current_mr=1500, now=now) == {"peak_mr": 1500, "source": "matches"}
    assert phase_peak(conn, 14, 10, current_mr=0, now=now) is None


def test_monitor_includes_phase_peak(conn):
    p = phase_range(conn, 14)[0] + 10_000
    insert_battles(conn, [match(0, ts=p, result=W, mr=1600), match(1, ts=p + 100, result=W, mr=1630)])
    m = mon.monitor(conn, session_start=p - 1, now=p + 200)
    assert m["me"]["phase_peak"] == {"peak_mr": 1630, "source": "matches"}
    put_peak(conn, 14, 22, 1642)
    assert mon.monitor(conn, session_start=p - 1, now=p + 200)["me"]["phase_peak"] == {
        "peak_mr": 1642, "source": "buckler"}


def test_phase_detail_peak_column(conn):
    import json

    conn.execute(
        "INSERT INTO season_snapshot VALUES (13, 1, 0, ?, 'buckler', NULL, 1)",
        (json.dumps({"character_league_infos": [
            {"character_id": 1, "is_played": True, "league_info": {"league_point": 30000, "master_rating": 1725}},
            {"character_id": 22, "is_played": True, "league_info": {"league_point": 20000, "master_rating": 1500}},
            {"character_id": 32, "is_played": True, "league_info": {"league_point": 9000, "master_rating": 0}},
        ]}),),
    )
    s13 = phase_range(conn, 13)[0]
    put_peak(conn, 13, 1, 1740)
    insert_battles(conn, [match(0, ts=s13 + 10, result=W, my_char=22, mr=1480)])
    rows = {r["character_id"]: r for r in seasons.phase_detail(conn, 13)["snapshot"]}
    assert (rows[1]["master_rating"], rows[1]["peak_mr"], rows[1]["peak_source"]) == (1725, 1740, "buckler")
    # From matches, but never below the final MR shown in the same row.
    assert (rows[22]["peak_mr"], rows[22]["peak_source"]) == (1500, "matches")
    assert (rows[32]["peak_mr"], rows[32]["peak_source"]) == (None, None)
