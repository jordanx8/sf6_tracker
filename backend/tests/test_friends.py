"""Friends screen backend: Buckler friend list, normalization, head-to-head and the cached API."""

import json

import httpx
import pytest

from sf6_tracker.buckler import client as bc
from sf6_tracker.buckler.normalize import friend_location, summarize_friend, summarize_friends

from .buckler_fakes import FIXTURES


def friend_props() -> dict:
    return json.loads((FIXTURES / "friend.json").read_text(encoding="utf-8"))["pageProps"]


def next_html(build_id: str) -> str:
    data = json.dumps({"buildId": build_id, "props": {}})
    return f'<html><script id="__NEXT_DATA__" type="application/json">{data}</script></html>'


# ============================================================== 1.1 client


def test_friends_fetches_friend_page_and_retries_stale_build_id():
    served = {"build": "OLD"}
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.path)
        if "/_next/data/" in request.url.path:
            if f"/_next/data/{served['build']}/" not in request.url.path:
                return httpx.Response(404)
            return httpx.Response(200, json={"pageProps": friend_props()})
        return httpx.Response(200, text=next_html(served["build"]))

    c = bc.BucklerClient(transport=httpx.MockTransport(handler))
    assert len(c.friends()["friend_list"]) == 4
    served["build"] = "NEW"  # Capcom redeploys
    assert len(c.friends()["friend_list"]) == 4
    data_calls = [p for p in seen if "/_next/data/" in p]
    assert all(p.endswith("/en/fighterslist/friend.json") for p in data_calls)
    assert data_calls[-2].split("/")[5] == "OLD" and data_calls[-1].split("/")[5] == "NEW"


@pytest.mark.parametrize("response", [
    httpx.Response(302, headers={"location": "https://www.streetfighter.com/6/buckler/auth/loginep"}),
    httpx.Response(200, json={"pageProps": {"__N_REDIRECT": "/auth/loginep?redirect_url=/fighterslist/friend"}}),
])
def test_friends_session_expiry_detected(response):
    def handler(request):
        if "/_next/data/" in request.url.path:
            return response
        return httpx.Response(200, text=next_html("B"))

    c = bc.BucklerClient(transport=httpx.MockTransport(handler))
    with pytest.raises(bc.SessionExpired):
        c.friends()


# ============================================================== 1.2 capture tool and fixture


def test_capture_saves_friend_page(tmp_path, monkeypatch):
    from sf6_tracker.buckler import capture
    from sf6_tracker.buckler.login import Session
    from sf6_tracker.paths import get_paths

    class FakeClient:
        def __init__(self, **kw):
            pass

        def resolve_build_id(self, sid):
            return "B"

        def play(self, sid):
            return {"play": {"current_season_id": 14}, "fighter_banner_info": {}}

        def friends(self):
            return friend_props()

        def close(self):
            pass

        def __getattr__(self, name):  # every other endpoint fails, which capture tolerates
            def fail(*a, **k):
                raise bc.BucklerError("not faked")
            return fail

    monkeypatch.setattr(capture, "BucklerClient", FakeClient)
    monkeypatch.setattr(capture, "load_session",
                        lambda p: Session(cookies=[], user_agent="UA", short_id=1, fighter_id="Me"))
    out = tmp_path / "raw"
    assert capture.capture(get_paths(tmp_path / "appdata"), out) == 0
    saved = json.loads((out / "friend.json").read_text(encoding="utf-8"))
    assert len(saved["friend_list"]) == 4


def test_committed_fixture_is_synthetic():
    names = {e["fighter_banner_info"]["personal_info"]["fighter_id"] for e in friend_props()["friend_list"]}
    assert names == {"FriendOffline", "FriendMenu", "FriendHub", "FriendRoom"}
    ids = {e["fighter_banner_info"]["personal_info"]["short_id"] for e in friend_props()["friend_list"]}
    assert all(3000000000 < i < 3000000100 for i in ids)


# ============================================================== 1.3 normalization


def test_summarize_fixture_friends():
    by_name = {f["fighter_id"]: f for f in summarize_friends(friend_props())}
    off = by_name["FriendOffline"]
    assert off["online"] is False and off["status_name"] == "Offline" and off["location"] is None
    assert off["character_name"] == "KEN" and off["master_rating"] == 1569 and off["league_point"] == 225000
    assert off["friend_since"] == 1_765_000_000 and off["last_play_at"] > 0

    menu = by_name["FriendMenu"]
    assert menu["online"] is True and menu["status_name"] == "Menu" and menu["location"] is None
    assert menu["platform"] == "CrossPlatform"

    hub = by_name["FriendHub"]
    assert hub["location"] == {"kind": "hub", "region": "North America", "server": "0042"}

    room = by_name["FriendRoom"]
    assert room["location"] == {"kind": "room", "passcode": True}


def test_summarize_friend_missing_keys():
    assert summarize_friend({}) is None
    assert summarize_friend(None) is None
    f = summarize_friend({"fighter_banner_info": {"personal_info": {"short_id": 5}}})
    assert f["short_id"] == 5 and f["fighter_id"] == "5"
    assert f["online"] is False and f["status_name"] == "Unknown" and f["location"] is None
    assert f["character_id"] is None and f["master_rating"] is None and f["last_play_at"] is None


def test_unknown_status_name_kept_verbatim():
    entry = friend_props()["friend_list"][0]
    entry["fighter_banner_info"]["online_status_info"]["online_status"] = 9
    entry["fighter_banner_info"]["online_status_info"]["online_status_data"]["online_status_name"] = "Training"
    f = summarize_friend(entry)
    assert f["online"] is True and f["status_name"] == "Training"


def test_location_only_for_online_friends_and_room_without_passcode():
    assert friend_location({"custom_room_room_id": "r1", "custom_room_required_pass_code": False}) == {
        "kind": "room", "passcode": False}
    assert friend_location({"battlehub_id": "", "custom_room_room_id": ""}) is None
    entry = friend_props()["friend_list"][2]  # hub friend
    entry["fighter_banner_info"]["online_status_info"]["online_status"] = 1
    assert summarize_friend(entry)["location"] is None


def test_summarize_friends_skips_bad_entries():
    props = friend_props()
    props["friend_list"].extend([None, "x", {"fighter_banner_info": {}}])
    assert len(summarize_friends(props)) == 4
    assert summarize_friends({}) == [] and summarize_friends(None) == []


# ============================================================== 2.1 head-to-head against a list of fighters

from fastapi.testclient import TestClient  # noqa: E402

from sf6_tracker.buckler.client import BucklerError, NotLoggedIn, SessionExpired  # noqa: E402
from sf6_tracker.db import open_store  # noqa: E402
from sf6_tracker.friends import CACHE_SEC, FriendsCache  # noqa: E402
from sf6_tracker.paths import get_paths  # noqa: E402
from sf6_tracker.server import create_app  # noqa: E402
from sf6_tracker.stats.friends import head_to_head  # noqa: E402

from .buckler_fakes import FakeClient, replay  # noqa: E402
from .helpers import insert_battles, match  # noqa: E402
from .test_buckler import make_worker  # noqa: E402

OFFLINE, MENU, HUB, ROOM = 3000000001, 3000000002, 3000000003, 3000000004
TS = 1_796_000_000


@pytest.fixture
def paths(tmp_path):
    return get_paths(tmp_path / "appdata")


@pytest.fixture
def store(paths):
    conn = open_store(paths.db)
    yield conn
    conn.close()


def test_head_to_head_totals_and_breakdown(store):
    insert_battles(store, [
        match(1, ts=TS, result=1, opp=MENU, battle_type=2),  # Casual win
        match(2, ts=TS + 1, result=1, opp=MENU, battle_type=4),  # Custom Room win
        match(3, ts=TS + 2, result=2, opp=MENU, battle_type=4),  # Custom Room loss
        match(4, ts=TS + 3, result=0, opp=MENU, battle_type=4),  # draw
        match(5, ts=TS + 4, result=1, opp=999),  # someone else
    ])
    insert_battles(store, [match(6, ts=TS - 10**6, result=2, opp=MENU, battle_type=1)], source="lpp6")
    h = head_to_head(store, [MENU, OFFLINE])
    assert set(h) == {MENU}  # never-played friends have no record
    total = h[MENU]["total"]
    assert (total["matches"], total["wins"], total["losses"], total["draws"]) == (5, 2, 2, 1)
    assert total["win_rate"] == 50.0
    by_type = {bt: (r["wins"], r["losses"]) for bt, r in h[MENU]["by_type"].items()}
    assert by_type == {1: (0, 1), 2: (1, 0), 4: (1, 1)}  # the imported LPP6 Ranked loss counts


def test_head_to_head_many_ids_and_empty(store):
    assert head_to_head(store, []) == {}
    insert_battles(store, [match(1, ts=TS, result=1, opp=1234)])
    assert set(head_to_head(store, list(range(1, 2000)))) == {1234}  # chunked past SQLite's parameter limit


# ============================================================== 2.2 cached endpoint


class FakeSync:
    """A SyncControl whose friend fetch is scripted per call."""

    def __init__(self):
        self.fetches = 0
        self.logins = 0
        self.next: Exception | None = None

    def status(self):
        return {"state": "idle", "logged_in": True}

    def refresh(self):
        pass

    def start_login(self):
        self.logins += 1

    def fetch_friends(self):
        self.fetches += 1
        if self.next is not None:
            raise self.next
        return friend_props()


class Clock:
    def __init__(self, t: float = 1_800_000_000):
        self.t = t

    def __call__(self):
        return self.t


@pytest.fixture
def api(paths):
    sync, clock = FakeSync(), Clock()
    app = create_app(paths, sync=sync, static_dir=None, friends=FriendsCache(sync.fetch_friends, clock))
    with TestClient(app) as c:
        yield c, sync, clock


def test_friends_endpoint_lists_sorted_with_records(api, paths):
    c, sync, clock = api
    conn = open_store(paths.db)
    insert_battles(conn, [match(1, ts=TS, result=1, opp=OFFLINE, battle_type=4)])
    conn.close()
    body = c.get("/api/friends").json()
    assert body["state"] == "ok" and body["error"] is None and body["fetched_at"] == int(clock.t)
    # Online first (room 10 min ago, menu 1h, hub 2h), then the offline friend.
    assert [f["fighter_id"] for f in body["friends"]] == ["FriendRoom", "FriendMenu", "FriendHub", "FriendOffline"]
    rec = {f["fighter_id"]: f["record"] for f in body["friends"]}
    assert rec["FriendOffline"]["total"]["wins"] == 1 and rec["FriendOffline"]["by_type"]["4"]["wins"] == 1
    assert rec["FriendMenu"] is None


def test_second_call_within_five_minutes_uses_cache(api):
    c, sync, clock = api
    c.get("/api/friends")
    clock.t += CACHE_SEC - 1
    body = c.get("/api/friends").json()
    assert sync.fetches == 1 and body["state"] == "ok" and len(body["friends"]) == 4
    assert body["fetched_at"] == int(clock.t - (CACHE_SEC - 1))


def test_cache_expires_after_five_minutes(api):
    c, sync, clock = api
    c.get("/api/friends")
    clock.t += CACHE_SEC
    assert c.get("/api/friends").json()["fetched_at"] == int(clock.t)
    assert sync.fetches == 2


def test_refresh_skips_cache(api):
    c, sync, clock = api
    c.get("/api/friends")
    clock.t += 30
    body = c.get("/api/friends", params={"refresh": 1}).json()
    assert sync.fetches == 2 and body["fetched_at"] == int(clock.t)


@pytest.mark.parametrize("exc,state", [
    (BucklerError("HTTP 500"), "error"),
    (httpx.ConnectError("no network"), "offline"),
])
def test_failed_refresh_keeps_stale_list(api, exc, state):
    c, sync, clock = api
    first = c.get("/api/friends").json()["fetched_at"]
    clock.t += CACHE_SEC + 60  # even an expired list is better than none
    sync.next = exc
    body = c.get("/api/friends", params={"refresh": 1}).json()
    assert body["state"] == state and body["error"]
    assert len(body["friends"]) == 4 and body["fetched_at"] == first


def test_failure_with_nothing_cached(api):
    c, sync, clock = api
    sync.next = BucklerError("HTTP 500")
    body = c.get("/api/friends").json()
    assert body["state"] == "error" and body["friends"] == [] and body["fetched_at"] is None


@pytest.mark.parametrize("exc,state", [
    (NotLoggedIn("logged_out"), "logged_out"),
    (SessionExpired("expired"), "session_expired"),
])
def test_logged_out_or_expired_never_starts_login(api, exc, state):
    c, sync, clock = api
    sync.next = exc
    body = c.get("/api/friends").json()
    assert body["state"] == state and body["friends"] == []
    assert sync.logins == 0


def test_no_sync_reports_disabled(paths):
    with TestClient(create_app(paths, static_dir=None)) as c:
        body = c.get("/api/friends").json()
    assert body["state"] == "disabled" and body["friends"] == []


def test_worker_fetch_friends_session_expiry_pauses_sync_without_login(paths, store):
    fake = FakeClient({1: []})
    logins = []
    w, _ = make_worker(paths, fake, login_fn=lambda p, prog: logins.append(1))
    assert len(w.fetch_friends()["friend_list"]) == 4
    fake.fail = SessionExpired("expired")
    with pytest.raises(SessionExpired):
        w.fetch_friends()
    assert w.status()["state"] == "session_expired" and logins == []
    with pytest.raises(NotLoggedIn) as e:
        w.fetch_friends()
    assert e.value.state == "session_expired"


def test_worker_fetch_friends_logged_out(paths):
    w, _ = make_worker(paths, FakeClient(), logged_in=False)
    with pytest.raises(NotLoggedIn) as e:
        w.fetch_friends()
    assert e.value.state == "logged_out"


# ============================================================== 2.3 sync never asks for friends


def test_sync_cycles_never_request_friend_list(paths, store):
    fake = FakeClient({1: [replay(i) for i in range(3)], 2: [replay(20, battle_type=2)]})
    w, _ = make_worker(paths, fake)
    for i in range(6):
        if i == 3:
            fake.logs[1].append(replay(50, opp=777))  # a new match triggers the profile refreshes too
        w.tick(store)
    assert fake.calls and not [c for c in fake.calls if c[0] == "friends"]
