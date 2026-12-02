import asyncio

import pytest
from fastapi.testclient import TestClient

from sf6_tracker.events import EventBus, format_sse, sse_stream
from sf6_tracker.paths import get_paths
from sf6_tracker.server import create_app
from sf6_tracker.settings import Settings

from .lpp6_fixture import build_lpp6


@pytest.fixture
def paths(tmp_path):
    return get_paths(tmp_path / "appdata")


@pytest.fixture
def client(paths, tmp_path):
    static = tmp_path / "static"
    static.mkdir()
    (static / "index.html").write_text("<title>SF6 Tracker</title>")
    app = create_app(paths, static_dir=static)
    with TestClient(app) as c:
        yield c


def test_health_and_static(client):
    assert client.get("/api/health").json()["ok"] is True
    assert "SF6 Tracker" in client.get("/").text


def test_meta(client):
    m = client.get("/api/meta").json()
    assert any(c["name"] == "AKUMA" for c in m["characters"])
    assert {"id": 3, "label": "Battle Hub"} in m["battle_types"]
    assert m["battle_count"] == 0


def test_import_then_query(client, tmp_path):
    src = build_lpp6(tmp_path / "lpp6")
    r = client.post("/api/import", json={"path": str(src)})
    assert r.status_code == 200, r.text
    assert r.json()["battles_added"] == 40
    st = client.get("/api/import/status").json()
    assert st["battle_count"] == 40 and st["last_import"]["status"] == "ok"

    log = client.post("/api/battles", json={"filters": {"battle_type": 1}, "mode": "sets"}).json()
    assert log["mode"] == "sets" and log["summary"]["matches"] == 10

    for kind in ("characters", "league", "trend", "hour", "matchups"):
        assert client.post(f"/api/winrates/{kind}", json={"filters": {}}).status_code == 200
    pts = client.post("/api/points", json={"filters": {"my_character": 22}, "point_type": "mr"}).json()
    assert pts["series"] and all(p["value"] > 0 for p in pts["series"])
    assert client.get("/api/monitor", params={"session_start": 0}).json()["session"]["matches"] == 10
    assert client.get("/api/seasons").json()["current"] is not None
    snap = client.get("/api/seasons/2").json()["snapshot"]
    assert snap and all("peak_mr" in r and "peak_source" in r for r in snap)


def test_import_bad_path(client, tmp_path):
    r = client.post("/api/import", json={"path": str(tmp_path / "missing")})
    assert r.status_code == 400 and "not found" in r.json()["detail"]


def test_bad_winrate_kind(client):
    assert client.post("/api/winrates/bogus", json={}).status_code == 422


def test_sync_endpoints_without_worker(client):
    assert client.get("/api/sync/status").json()["state"] == "disabled"
    assert client.post("/api/sync/refresh").status_code == 200


# ---------------------------------------------------------------- 4.8 settings


def test_settings_round_trip_survives_restart(paths, tmp_path):
    static = tmp_path / "s"
    static.mkdir()
    (static / "index.html").write_text("x")
    with TestClient(create_app(paths, static_dir=static)) as c:
        c.patch("/api/settings", json={
            "window": {"width": 1200, "x": 50},
            "monitor": {"point_type": "lp", "show_opponent_name": False},
            "sync": {"interval_sec": 60},
            "filters": {"analytics": {"phase": 13, "battle_type": 1, "mode": "sets"}},
            "ui": {"theme": "day"},
        })
    with TestClient(create_app(paths, static_dir=static)) as c:
        s = c.get("/api/settings").json()
    assert s["window"]["width"] == 1200 and s["window"]["height"] == 1000
    assert s["monitor"]["point_type"] == "lp" and s["monitor"]["show_opponent_name"] is False
    assert s["sync"]["interval_sec"] == 60
    assert s["filters"]["analytics"]["mode"] == "sets"
    assert s["ui"]["theme"] == "day"


def test_settings_validation(tmp_path):
    s = Settings(tmp_path / "settings.json")
    assert s.update({"sync": {"interval_sec": 5}})["sync"]["interval_sec"] == 30
    assert s.update({"monitor": {"point_type": "xp"}})["monitor"]["point_type"] == "mr"
    s2 = Settings(tmp_path / "settings.json")
    s2.update({"filters": {"points": {"phase": 1}}})
    s2.update({"filters": {"analytics": {"phase": 2}}})
    assert set(s2.get()["filters"]) == {"points", "analytics"}


def test_theme_setting_defaults_to_match_windows_and_is_validated(tmp_path):
    s = Settings(tmp_path / "settings.json")
    assert s.get()["ui"]["theme"] == "system"
    for theme in ("night", "day", "system"):
        assert s.update({"ui": {"theme": theme}})["ui"]["theme"] == theme
    assert s.update({"ui": {"theme": "sepia"}})["ui"]["theme"] == "system"
    assert s.update({"ui": "broken"})["ui"] == {"theme": "system"}


def test_settings_corrupt_file_falls_back(tmp_path):
    p = tmp_path / "settings.json"
    p.write_text("{not json")
    assert Settings(p).get()["sync"]["interval_sec"] == 45


# ---------------------------------------------------------------- 4.9 events


def test_event_reaches_subscriber():
    async def run():
        bus = EventBus()
        disconnected = asyncio.Event()

        async def is_disconnected():
            return disconnected.is_set()

        gen = sse_stream(bus, is_disconnected)
        assert await gen.__anext__() == ": connected\n\n"
        nxt = asyncio.create_task(gen.__anext__())
        await asyncio.sleep(0)
        # publish from another thread, as the sync worker does
        await asyncio.to_thread(bus.publish, "data_changed", {"reason": "sync"})
        msg = await asyncio.wait_for(nxt, 2)
        assert msg == 'event: data_changed\ndata: {"reason": "sync"}\n\n'
        disconnected.set()
        await gen.aclose()

    asyncio.run(run())


def test_new_subscriber_gets_last_sync_status():
    async def run():
        bus = EventBus()
        bus.publish("sync_status", {"state": "idle"})
        q, unsub = bus.subscribe()
        assert (await q.get())["data"] == {"state": "idle"}
        unsub()

    asyncio.run(run())


def test_format_sse():
    assert format_sse({"event": "x", "data": {"a": 1}}) == 'event: x\ndata: {"a": 1}\n\n'


def test_phase_detail_reports_buckler_peak(client, paths):
    import json

    from sf6_tracker.db import connect

    c = connect(paths.db)
    c.execute("INSERT INTO season_snapshot VALUES (13, 1, 0, ?, 'buckler', NULL, 1)", (json.dumps(
        {"character_league_infos": [{"character_id": 1, "is_played": True,
                                     "league_info": {"league_point": 30000, "master_rating": 1725}}]}),))
    c.execute("INSERT INTO phase_peak VALUES (13, 1, 1740, 'buckler', 1)")
    c.close()
    row = client.get("/api/seasons/13").json()["snapshot"][0]
    assert (row["master_rating"], row["peak_mr"], row["peak_source"]) == (1725, 1740, "buckler")
