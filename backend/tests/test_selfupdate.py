"""In-app updates: signing, release assets, download, verification, staging, install API."""

import hashlib
import importlib.util
import io
import os
import sys
import threading
import zipfile
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from sf6_tracker import __version__, release_key, selfupdate, signing, updates
from sf6_tracker.events import EventBus
from sf6_tracker.paths import get_paths
from sf6_tracker.selfupdate import ReleaseAssets, VerifyError
from sf6_tracker.server import create_app
from sf6_tracker.settings import Settings

ROOT = Path(__file__).resolve().parents[2]
REPO = "jordanx8/sf6_tracker"
NEWER = f"{int(__version__.split('.')[0]) + 1}.0.0"
DL = f"https://github.com/{REPO}/releases/download/v{NEWER}/"


def load_script(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def make_zip(entries=None) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, data in (entries or {"sf6_tracker/sf6_tracker.exe": b"MZ fake exe",
                                       "sf6_tracker/_internal/lib.dll": b"x" * 200_000}).items():
            zf.writestr(name, data)
    return buf.getvalue()


@pytest.fixture(scope="module")
def keys():
    return signing.generate_keypair()


def build_release(private, version=NEWER, zip_bytes=None):
    """Files of a signed release: {name: bytes}."""
    zip_name = f"sf6_tracker-v{version}-win64.zip"
    zb = zip_bytes if zip_bytes is not None else make_zip()
    sums = f"{hashlib.sha256(zb).hexdigest()}  {zip_name}\n".encode()
    return {zip_name: zb, selfupdate.SUMS_NAME: sums, selfupdate.SIG_NAME: signing.sign(sums, private)}


def release_json(files, version=NEWER, base=DL):
    return {"tag_name": f"v{version}", "html_url": f"https://github.com/{REPO}/releases/tag/v{version}",
            "body": "notes", "published_at": "2026-12-05T10:00:00Z",
            "assets": [{"name": n, "browser_download_url": base + n} for n in files]}


def github(files, version=NEWER, calls=None, redirect_to="https://release-assets.githubusercontent.com/"):
    """Fake GitHub: latest-release API plus asset downloads that redirect to the asset host."""
    def handler(req: httpx.Request) -> httpx.Response:
        if calls is not None:
            calls.append(str(req.url))
        url = str(req.url)
        if url.endswith("/releases/latest"):
            return httpx.Response(200, json=release_json(files, version))
        if url.startswith(DL):
            return httpx.Response(302, headers={"location": redirect_to + url[len(DL):]})
        if url.startswith(redirect_to):
            name = url[len(redirect_to):]
            if name in files:
                return httpx.Response(200, content=files[name])
        return httpx.Response(404)
    return httpx.MockTransport(handler)


# ------------------------------------------------------------ 1.2 key generation + signing

def test_make_release_key_writes_matching_public_key(tmp_path, keys):
    mk = load_script("make_release_key")
    key_file, priv_file = tmp_path / "release_key.py", tmp_path / "priv.txt"
    assert mk.main(["--key-file", str(key_file), "--private-out", str(priv_file)]) == 0
    ns = {}
    exec(key_file.read_text(encoding="utf-8"), ns)
    private = priv_file.read_text().strip()
    assert signing.public_from_private(private) == ns["PUBLIC_KEY"]
    sig = signing.sign(b"hello", private)
    assert signing.verify(b"hello", sig, ns["PUBLIC_KEY"])
    assert not signing.verify(b"hellO", sig, ns["PUBLIC_KEY"])
    assert not signing.verify(b"hello", sig, keys[1])


def test_built_in_public_key_is_valid():
    assert len(signing._decode(release_key.PUBLIC_KEY)) == 32


def test_verify_never_raises(keys):
    assert not signing.verify(b"x", b"not base64!!", keys[1])
    assert not signing.verify(b"x", b"\xff\xfe", keys[1])
    assert not signing.verify(b"x", signing.sign(b"x", keys[0]), "garbage")


# ------------------------------------------------------------ 1.3 release signing step

def test_sign_checksums_writes_valid_signature(tmp_path, keys):
    sc = load_script("sign_checksums")
    (tmp_path / "SHA256SUMS.txt").write_bytes(b"abc  file.zip\n")
    out = sc.sign_release(tmp_path, keys[0], keys[1])
    assert out.name == "SHA256SUMS.txt.sig"
    assert signing.verify(b"abc  file.zip\n", out.read_bytes(), keys[1])


@pytest.mark.parametrize("key", [None, "", "   ", "not-a-key"])
def test_sign_checksums_refuses_missing_or_invalid_key(tmp_path, key, keys):
    sc = load_script("sign_checksums")
    (tmp_path / "SHA256SUMS.txt").write_bytes(b"abc  file.zip\n")
    with pytest.raises(SystemExit):
        sc.sign_release(tmp_path, key, keys[1])
    assert not (tmp_path / "SHA256SUMS.txt.sig").exists()


def test_sign_checksums_refuses_wrong_key_and_missing_sums(tmp_path, keys):
    sc = load_script("sign_checksums")
    other_private, _ = signing.generate_keypair()
    (tmp_path / "SHA256SUMS.txt").write_bytes(b"abc\n")
    with pytest.raises(SystemExit, match="doesn't match"):
        sc.sign_release(tmp_path, other_private, keys[1])
    with pytest.raises(SystemExit, match="missing"):
        sc.sign_release(tmp_path / "nope", keys[0], keys[1])


def test_sign_checksums_main_reads_env(tmp_path, keys, monkeypatch):
    sc = load_script("sign_checksums")
    monkeypatch.delenv("RELEASE_SIGNING_KEY", raising=False)
    (tmp_path / "SHA256SUMS.txt").write_bytes(b"abc\n")
    with pytest.raises(SystemExit):
        sc.main([str(tmp_path)])


# ------------------------------------------------------------ 2.1 release assets

def test_parse_assets_signed(keys):
    files = build_release(keys[0])
    a, reason = selfupdate.parse_assets(release_json(files), NEWER, REPO)
    assert reason is None and a.signed and a.zip_url == DL + f"sf6_tracker-v{NEWER}-win64.zip"


def test_parse_assets_unsigned_and_missing(keys):
    files = build_release(keys[0])
    files.pop(selfupdate.SIG_NAME)
    a, reason = selfupdate.parse_assets(release_json(files), NEWER, REPO)
    assert a is not None and not a.signed and "isn't signed" in reason
    a, reason = selfupdate.parse_assets({"assets": []}, NEWER, REPO)
    assert a is None and "no app download" in reason
    a, reason = selfupdate.parse_assets(release_json(build_release(keys[0], "0.0.1")), NEWER, REPO)
    assert a is None


@pytest.mark.parametrize("base", [
    "https://evil.example/x/", "http://github.com/jordanx8/sf6_tracker/releases/download/v1/",
    "https://github.com/someone/else/releases/download/v1/", "https://github.com.evil.example/",
])
def test_parse_assets_rejects_foreign_urls(keys, base, monkeypatch):
    monkeypatch.delenv(selfupdate.API_ENV, raising=False)
    a, reason = selfupdate.parse_assets(release_json(build_release(keys[0]), base=base), NEWER, REPO)
    assert a is None and "aren't hosted on GitHub" in reason


def test_check_latest_attaches_assets(keys):
    files = build_release(keys[0])
    s = updates.check_latest("0.0.1", transport=github(files))
    assert s.state == "available" and s.assets.signed
    assert "assets" not in s.to_dict()


# ------------------------------------------------------------ 2.2 verification

@pytest.fixture
def signed(tmp_path, keys):
    files = build_release(keys[0])
    name = f"sf6_tracker-v{NEWER}-win64.zip"
    z = tmp_path / name
    z.write_bytes(files[name])
    return z, files[selfupdate.SUMS_NAME], files[selfupdate.SIG_NAME], name


def test_verify_valid(signed, keys):
    z, sums, sig, name = signed
    selfupdate.verify_download(z, sums, sig, name, keys[1])


def test_verify_tampered_zip(signed, keys):
    z, sums, sig, name = signed
    z.write_bytes(z.read_bytes() + b"!")
    with pytest.raises(VerifyError) as e:
        selfupdate.verify_download(z, sums, sig, name, keys[1])
    assert e.value.kind == "checksum_mismatch"


def test_verify_tampered_sums(signed, keys):
    z, sums, sig, name = signed
    bad = sums.replace(sums[:4], b"0000")
    with pytest.raises(VerifyError) as e:
        selfupdate.verify_download(z, bad, sig, name, keys[1])
    assert e.value.kind == "bad_signature"


def test_verify_wrong_key(signed):
    z, sums, sig, name = signed
    _, other_public = signing.generate_keypair()
    with pytest.raises(VerifyError) as e:
        selfupdate.verify_download(z, sums, sig, name, other_public)
    assert e.value.kind == "bad_signature"


def test_verify_missing_line(signed, keys):
    z, _, _, name = signed
    sums = b"0" * 64 + b"  other.zip\n"
    with pytest.raises(VerifyError) as e:
        selfupdate.verify_download(z, sums, signing.sign(sums, keys[0]), name, keys[1])
    assert e.value.kind == "missing_checksum"


# ------------------------------------------------------------ 2.3 download

def test_download_follows_github_redirect_with_progress(tmp_path, keys):
    files = build_release(keys[0])
    name = f"sf6_tracker-v{NEWER}-win64.zip"
    seen = []
    out = selfupdate.download(DL + name, tmp_path / name, transport=github(files),
                              on_progress=lambda d, t: seen.append((d, t)))
    assert out.read_bytes() == files[name]
    assert seen[-1] == (len(files[name]), len(files[name]))
    assert not list(tmp_path.glob("*.part"))


def test_download_refuses_foreign_redirect(tmp_path, keys):
    files = build_release(keys[0])
    name = f"sf6_tracker-v{NEWER}-win64.zip"
    with pytest.raises(selfupdate.DownloadError, match="Refused"):
        selfupdate.download(DL + name, tmp_path / name, transport=github(files, redirect_to="https://evil.example/"))
    assert not list(tmp_path.iterdir())


def test_download_cancel_leaves_nothing(tmp_path, keys):
    files = build_release(keys[0])
    name = f"sf6_tracker-v{NEWER}-win64.zip"
    cancel = threading.Event()
    with pytest.raises(selfupdate.Cancelled):
        selfupdate.download(DL + name, tmp_path / name, transport=github(files), cancel=cancel,
                            on_progress=lambda d, t: cancel.set())
    assert not list(tmp_path.iterdir())


def test_download_http_error(tmp_path):
    t = httpx.MockTransport(lambda r: httpx.Response(500))
    with pytest.raises(selfupdate.DownloadError, match="500"):
        selfupdate.download(DL + "x", tmp_path / "x", transport=t)


# ------------------------------------------------------------ 2.4 staging

def test_extract_safely(tmp_path):
    z = tmp_path / "r.zip"
    z.write_bytes(make_zip())
    exe = selfupdate.extract_safely(z, tmp_path / "staged")
    assert exe == tmp_path / "staged" / "sf6_tracker" / "sf6_tracker.exe" and exe.is_file()


@pytest.mark.parametrize("entry", ["../evil.txt", "sf6_tracker/../../evil.txt", "/abs.txt", "C:/abs.txt",
                                   "sf6_tracker\\..\\..\\evil.txt"])
def test_extract_rejects_zip_slip(tmp_path, entry):
    z = tmp_path / "r.zip"
    z.write_bytes(make_zip({"sf6_tracker/sf6_tracker.exe": b"MZ", entry: b"bad"}))
    with pytest.raises(VerifyError) as e:
        selfupdate.extract_safely(z, tmp_path / "out" / "staged")
    assert e.value.kind == "unsafe_archive"
    assert not (tmp_path / "out" / "staged").exists()
    assert not (tmp_path / "evil.txt").exists() and not (tmp_path / "out" / "evil.txt").exists()


def test_extract_missing_exe_and_bad_zip(tmp_path):
    z = tmp_path / "r.zip"
    z.write_bytes(make_zip({"other/readme.txt": b"hi"}))
    with pytest.raises(VerifyError) as e:
        selfupdate.extract_safely(z, tmp_path / "staged")
    assert e.value.kind == "missing_exe"
    z.write_bytes(b"not a zip")
    with pytest.raises(VerifyError) as e:
        selfupdate.extract_safely(z, tmp_path / "staged")
    assert e.value.kind == "bad_archive"


# ------------------------------------------------------------ 2.5 capability

def test_capability_dev_checkout(tmp_path):
    ok, reason = selfupdate.self_update_capability(None, False)
    assert not ok and "installed app" in reason
    assert selfupdate.self_update_capability(tmp_path, False)[0] is False


def test_capability_writable_and_read_only(tmp_path, monkeypatch):
    app = tmp_path / "sf6_tracker"
    app.mkdir()
    assert selfupdate.self_update_capability(app, True) == (True, None)
    monkeypatch.setattr(selfupdate, "_writable", lambda d: d != app)
    ok, reason = selfupdate.self_update_capability(app, True)
    assert not ok and "isn't writable" in reason


# ------------------------------------------------------------ installer + results

def make_installer(tmp_path, keys, files, **kw):
    paths = get_paths(tmp_path / "data")
    bus = EventBus()
    events = []
    orig = bus.publish
    bus.publish = lambda kind, data: (events.append((kind, data)), orig(kind, data))
    inst = selfupdate.Installer(paths, bus, transport=github(files), public_key=keys[1], **kw)
    return paths, inst, events


def assets_for(files):
    return selfupdate.parse_assets(release_json(files), NEWER, REPO)[0]


def test_installer_stages_verified_release(tmp_path, keys):
    files = build_release(keys[0])
    ready = []
    paths, inst, events = make_installer(tmp_path, keys, files, on_ready=lambda exe, v: ready.append((exe, v)))
    inst.start(assets_for(files))
    inst.join(10)
    st = inst.state()
    assert st["state"] == "ready", st
    exe = paths.root / "updates" / f"v{NEWER}" / "staged" / "sf6_tracker" / "sf6_tracker.exe"
    assert ready == [(exe, NEWER)] and exe.is_file()
    assert not list((paths.root / "updates" / f"v{NEWER}").glob("*.zip"))
    kinds = [e[1]["state"] for e in events if e[0] == "update_progress"]
    assert kinds[0] == "downloading" and "verifying" in kinds and kinds[-1] == "ready"
    with pytest.raises(selfupdate.AlreadyRunning):
        inst.start(assets_for(files))


def test_installer_bad_signature_fails_and_cleans_up(tmp_path, keys):
    other_private, _ = signing.generate_keypair()
    files = build_release(other_private)
    paths, inst, _ = make_installer(tmp_path, keys, files)
    inst.start(assets_for(files))
    inst.join(10)
    st = inst.state()
    assert st["state"] == "failed" and st["error_kind"] == "bad_signature"
    assert not (paths.root / "updates" / f"v{NEWER}").exists()
    inst.start(assets_for(build_release(keys[0])))  # can try again after a failure
    inst.join(10)


def test_installer_tampered_zip(tmp_path, keys):
    files = build_release(keys[0])
    name = f"sf6_tracker-v{NEWER}-win64.zip"
    files[name] = files[name] + b"tampered"
    paths, inst, _ = make_installer(tmp_path, keys, files)
    inst.start(assets_for(files))
    inst.join(10)
    assert inst.state()["error_kind"] == "checksum_mismatch"
    assert not (paths.root / "updates" / f"v{NEWER}").exists()


def test_installer_cancel_returns_to_idle(tmp_path, keys, monkeypatch):
    files = build_release(keys[0])
    paths, inst, _ = make_installer(tmp_path, keys, files)
    real = selfupdate.download

    def slow(url, dest, **kw):
        if url.endswith(".zip"):
            inst.cancel()
        return real(url, dest, **kw)
    monkeypatch.setattr(selfupdate, "download", slow)
    inst.start(assets_for(files))
    inst.join(10)
    assert inst.state()["state"] == "idle"
    assert not (paths.root / "updates" / f"v{NEWER}").exists()


def test_failed_notice_shown_once_and_finish_cleans_up(tmp_path):
    paths = get_paths(tmp_path / "data")
    selfupdate.record_last_update(paths, "0.4.0", "0.5.0", False, "exited with code 1")
    first = selfupdate.take_failed_notice(paths)
    assert first["to"] == "0.5.0" and first["from"] == "0.4.0"
    assert selfupdate.take_failed_notice(paths) is None

    app = tmp_path / "inst" / "sf6_tracker"
    app.mkdir(parents=True)
    (tmp_path / "inst" / "sf6_tracker.old-v0.4.0").mkdir()
    (paths.root / "updates" / "v0.0.1" / "staged").mkdir(parents=True)
    (paths.root / "updates" / f"v{NEWER}").mkdir(parents=True)
    selfupdate.finish_update(paths, app, "0.4.0")
    last = selfupdate.read_last_update(paths)
    assert last["ok"] and last["to"] == __version__
    assert not (tmp_path / "inst" / "sf6_tracker.old-v0.4.0").exists() and app.exists()
    assert not (paths.root / "updates" / "v0.0.1").exists()
    assert (paths.root / "updates" / f"v{NEWER}").exists()  # newer than running: kept
    assert selfupdate.take_failed_notice(paths) is None


# ------------------------------------------------------------ 2.6 API

def make_app(tmp_path, keys, files, capability=(True, None)):
    paths = get_paths(tmp_path / "d")
    settings, bus = Settings(paths.settings), EventBus()
    t = github(files)
    inst = selfupdate.Installer(paths, bus, transport=t, public_key=keys[1])
    checker = updates.UpdateChecker(settings, bus, transport=t, paths=paths, installer=inst,
                                    capability=capability)
    return create_app(paths, bus=bus, settings=settings, updates=checker, static_dir=None), checker, inst


def test_api_install_flow(tmp_path, keys):
    app, checker, inst = make_app(tmp_path, keys, build_release(keys[0]))
    with TestClient(app) as c:
        body = c.get("/api/update").json()
        assert body["can_self_update"] is False and body["install"]["state"] == "idle"
        assert c.post("/api/update/install").status_code == 400  # nothing announced yet
        checker.start()
        checker.join(5)
        body = c.get("/api/update").json()
        assert body["state"] == "available" and body["can_self_update"] is True
        assert body["self_update_reason"] is None and body["failed_update"] is None
        assert c.post("/api/update/install").status_code == 200
        inst.join(10)
        assert c.get("/api/update").json()["install"]["state"] == "ready"
        assert c.post("/api/update/install").status_code == 409
        assert c.delete("/api/update/install").status_code == 200


def test_api_install_refused_when_not_capable_or_unsigned(tmp_path, keys):
    app, checker, _ = make_app(tmp_path, keys, build_release(keys[0]),
                               capability=(False, "In-app updates work only in the installed app."))
    with TestClient(app) as c:
        checker.start()
        checker.join(5)
        body = c.get("/api/update").json()
        assert body["can_self_update"] is False and "installed app" in body["self_update_reason"]
        r = c.post("/api/update/install")
        assert r.status_code == 400 and "installed app" in r.json()["detail"]

    files = build_release(keys[0])
    files.pop(selfupdate.SIG_NAME)
    app, checker, _ = make_app(tmp_path / "u", keys, files)
    with TestClient(app) as c:
        checker.start()
        checker.join(5)
        body = c.get("/api/update").json()
        assert body["can_self_update"] is False and "isn't signed" in body["self_update_reason"]


def test_api_reports_failed_update_once(tmp_path, keys):
    paths = get_paths(tmp_path / "d")
    selfupdate.record_last_update(paths, "0.4.0", "0.5.0", False, "exited with code 1")
    app, _, _ = make_app(tmp_path, keys, build_release(keys[0]))
    with TestClient(app) as c:
        failed = c.get("/api/update").json()["failed_update"]
        assert failed["to"] == "0.5.0" and failed["from"] == "0.4.0"
        assert failed["url"] == f"https://github.com/{REPO}/releases/tag/v0.5.0"
    app, _, _ = make_app(tmp_path, keys, build_release(keys[0]))
    with TestClient(app) as c:
        body = c.get("/api/update").json()
        assert body["failed_update"] is None and body["last_update"]["ok"] is False
