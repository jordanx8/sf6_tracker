import httpx
import pytest
from fastapi.testclient import TestClient

from sf6_tracker import __version__, updates
from sf6_tracker.desktop import is_allowed_url
from sf6_tracker.events import EventBus
from sf6_tracker.paths import get_paths
from sf6_tracker.server import create_app
from sf6_tracker.settings import Settings


# A release always newer than the running app. Tests that use the real running
# version must not hard-code the "newer" release, because the release workflow
# stamps __version__ from the tag (v0.3.0 used to be "newer" until it shipped).
NEWER = f"{int(__version__.split('.')[0]) + 1}.0.0"


def release(tag="v0.3.0", url="https://github.com/jordanx8/sf6_tracker/releases/tag/v0.3.0", body="## What's new\n- Calendar"):
    return {"tag_name": tag, "html_url": url, "body": body, "published_at": "2026-12-05T10:00:00Z", "draft": False}


def transport(status=200, payload=None, calls=None, exc=None):
    def handler(request: httpx.Request) -> httpx.Response:
        if calls is not None:
            calls.append(request)
        if exc:
            raise exc
        return httpx.Response(status, json=payload if payload is not None else {})
    return httpx.MockTransport(handler)


# ------------------------------------------------------------ 1.1 version

def test_version_is_single_source(tmp_path):
    import importlib.metadata as md

    assert updates.parse_version(__version__) is not None
    assert md.version("sf6-tracker") == __version__
    app = create_app(get_paths(tmp_path / "d"), static_dir=None)
    with TestClient(app) as c:
        assert c.get("/api/health").json()["version"] == __version__


# ------------------------------------------------------------ 2.2 comparison + check

@pytest.mark.parametrize("latest,current,newer", [
    ("0.3.0", "0.2.0", True), ("v0.2.1", "0.2.0", True), ("1.0.0", "0.9.9", True), ("0.10.0", "0.9.0", True),
    ("0.2.0", "0.2.0", False), ("0.1.9", "0.2.0", False), ("v0.3.0-beta", "0.2.0", False), ("", "0.2.0", False),
    (None, "0.2.0", False), ("0.3.0", "dev", False),
])
def test_is_newer(latest, current, newer):
    assert updates.is_newer(latest, current) is newer


def test_check_newer_release():
    calls = []
    s = updates.check_latest("0.2.0", transport=transport(payload=release(), calls=calls))
    assert (s.state, s.latest, s.current) == ("available", "0.3.0", "0.2.0")
    assert s.url.startswith("https://github.com/") and "Calendar" in s.notes
    assert len(calls) == 1
    req = calls[0]
    assert req.url.path == "/repos/jordanx8/sf6_tracker/releases/latest"
    assert req.headers["user-agent"] == "sf6-tracker-update-check"
    assert "cookie" not in req.headers and "authorization" not in req.headers


@pytest.mark.parametrize("tag", ["v0.2.0", "v0.1.0", "nightly"])
def test_check_same_older_or_unparseable(tag):
    s = updates.check_latest("0.2.0", transport=transport(payload=release(tag=tag)))
    assert s.state == "up_to_date"


def test_check_404_private_repo():
    s = updates.check_latest("0.2.0", transport=transport(status=404, payload={"message": "Not Found"}))
    assert s.state == "failed" and "public" in s.error


def test_check_rate_limited():
    s = updates.check_latest("0.2.0", transport=transport(status=403))
    assert s.state == "failed" and "403" in s.error


def test_check_network_error():
    s = updates.check_latest("0.2.0", transport=transport(exc=httpx.ConnectError("offline")))
    assert s.state == "failed" and "ConnectError" in s.error


def test_non_github_release_url_dropped():
    s = updates.check_latest("0.2.0", transport=transport(payload=release(url="https://evil.example/x")))
    assert s.state == "available" and s.url is None


def test_repo_override(monkeypatch):
    monkeypatch.setenv(updates.REPO_ENV, "someone/fork")
    assert updates.releases_url().endswith("/repos/someone/fork/releases/latest")


# ------------------------------------------------------------ 2.1 settings / 2.3 launch + endpoint

def test_update_settings_defaults_and_round_trip(tmp_path):
    s = Settings(tmp_path / "settings.json")
    assert s.get()["update"] == {"check_on_launch": True, "skipped_version": None}
    s.update({"update": {"skipped_version": "0.3.0"}})
    s2 = Settings(tmp_path / "settings.json")
    assert s2.get()["update"] == {"check_on_launch": True, "skipped_version": "0.3.0"}


def test_launch_check_runs_exactly_once(tmp_path):
    calls = []
    bus = EventBus()
    payload = release(tag=f"v{NEWER}")
    checker = updates.UpdateChecker(Settings(tmp_path / "s.json"), bus, transport=transport(payload=payload, calls=calls))
    checker.start()
    checker.start()  # a second call does nothing
    checker.join(5)
    assert len(calls) == 1
    st = checker.status()
    assert st["state"] == "available" and st["latest"] == NEWER and st["skipped_version"] is None
    assert bus.last["update_status"]["data"]["state"] == "available"


def test_launch_check_disabled_makes_no_request(tmp_path):
    calls = []
    settings = Settings(tmp_path / "s.json")
    settings.update({"update": {"check_on_launch": False}})
    checker = updates.UpdateChecker(settings, EventBus(), transport=transport(payload=release(), calls=calls))
    checker.start()
    checker.join(1)
    assert calls == [] and checker.status()["state"] == "disabled"


def test_api_update_endpoint(tmp_path):
    paths = get_paths(tmp_path / "d")
    settings = Settings(paths.settings)
    bus = EventBus()
    checker = updates.UpdateChecker(settings, bus, transport=transport(payload=release(tag=f"v{NEWER}")))
    app = create_app(paths, bus=bus, settings=settings, updates=checker, static_dir=None)
    with TestClient(app) as c:
        assert c.get("/api/update").json()["state"] == "not_checked"
        checker.start()
        checker.join(5)
        body = c.get("/api/update").json()
        assert body["state"] == "available" and body["current"] == __version__
        c.patch("/api/settings", json={"update": {"skipped_version": NEWER}})
        assert c.get("/api/update").json()["skipped_version"] == NEWER


# ------------------------------------------------------------ 2.4 open_url allow-list

@pytest.mark.parametrize("url,ok", [
    ("https://github.com/jordanx8/sf6_tracker/releases/tag/v0.3.0", True),
    ("http://github.com/x", False),
    ("https://github.com.evil.example/x", False),
    ("https://evil.example/?https://github.com/", False),
    ("file:///C:/Windows/system32/calc.exe", False),
    (None, False),
    ("https://github.com/x y", False),
])
def test_open_url_allow_list(url, ok):
    assert is_allowed_url(url) is ok
