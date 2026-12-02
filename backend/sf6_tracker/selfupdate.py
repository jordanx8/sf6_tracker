"""Download, verify and stage a release from inside the app (app-self-update).

Flow (design D1-D3, D6): the user clicks "Update now" -> download SHA256SUMS.txt,
its signature and the zip into %LOCALAPPDATA%/sf6_tracker/updates/vX.Y.Z/ ->
check the signature against the built-in release key and the zip's SHA-256 ->
extract into staged/ -> state "ready". The desktop shell then hands off to the
staged build's ``apply-update`` command (see ``apply_update.py``).

Nothing here touches the installed app or the user's data; any failure or a
cancel deletes the version's download folder.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import shutil
import sys
import threading
import time
import zipfile
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx

from . import __version__, release_key, signing
from .paths import DataPaths

log = logging.getLogger(__name__)

USER_AGENT = "sf6-tracker-update-check"  # same as the check; no cookies or tokens are sent
API_ENV = "SF6_TRACKER_UPDATE_API"  # local fake GitHub (tests / end-to-end check)
# Where github.com redirects release downloads (release-assets... today, objects... before).
DOWNLOAD_HOSTS = ("github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com")
MAX_REDIRECTS = 5
CHUNK = 64 * 1024
SUMS_NAME = "SHA256SUMS.txt"
SIG_NAME = "SHA256SUMS.txt.sig"
EXE_NAME = "sf6_tracker.exe"
APP_DIR = "sf6_tracker"  # top folder inside the release zip


# ----------------------------------------------------------------------------- assets (2.1)


@dataclass(frozen=True)
class ReleaseAssets:
    version: str
    zip_name: str
    zip_url: str
    sums_url: str
    sig_url: str | None

    @property
    def signed(self) -> bool:
        return self.sig_url is not None


def _test_base() -> str | None:
    base = os.environ.get(API_ENV)
    return base.rstrip("/") + "/" if base else None


def asset_url_ok(url: Any, repo: str) -> bool:
    """Only this repository's GitHub release-asset URLs (or the local fake API in tests)."""
    if not isinstance(url, str) or any(ch.isspace() for ch in url):
        return False
    test = _test_base()
    if test and url.startswith(test):
        return True
    return url.startswith(f"https://github.com/{repo}/releases/download/")


def parse_assets(data: dict[str, Any], version: str, repo: str) -> tuple[ReleaseAssets | None, str | None]:
    """The zip, checksum and signature assets of a release, or None and the reason."""
    zip_name = f"sf6_tracker-v{version}-win64.zip"
    urls: dict[str, str] = {}
    for a in data.get("assets") or []:
        if isinstance(a, dict) and isinstance(a.get("name"), str):
            urls[a["name"]] = a.get("browser_download_url")
    if zip_name not in urls or SUMS_NAME not in urls:
        return None, "This release has no app download attached."
    if not asset_url_ok(urls[zip_name], repo) or not asset_url_ok(urls[SUMS_NAME], repo):
        return None, "This release's files aren't hosted on GitHub."
    sig = urls.get(SIG_NAME)
    if sig is not None and not asset_url_ok(sig, repo):
        return None, "This release's files aren't hosted on GitHub."
    assets = ReleaseAssets(version, zip_name, urls[zip_name], urls[SUMS_NAME], sig)
    if not assets.signed:
        return assets, "This release isn't signed, so it can't be installed from the app."
    return assets, None


# ----------------------------------------------------------------------------- verification (2.2)


class VerifyError(Exception):
    def __init__(self, kind: str, message: str):
        super().__init__(message)
        self.kind = kind


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def expected_hash(sums: bytes, name: str) -> str | None:
    for line in sums.decode("utf-8", "replace").splitlines():
        parts = line.strip().split()
        if len(parts) == 2 and parts[1].lstrip("*") == name and re.fullmatch(r"[0-9a-fA-F]{64}", parts[0]):
            return parts[0].lower()
    return None


def verify_download(zip_path: Path, sums: bytes, sig: bytes, zip_name: str,
                    public_key: str = release_key.PUBLIC_KEY) -> None:
    """Raise VerifyError unless SHA256SUMS.txt is signed by the release key and lists the zip's hash."""
    if not signing.verify(sums, sig, public_key):
        raise VerifyError("bad_signature", "The release's signature isn't valid, so it wasn't installed.")
    want = expected_hash(sums, zip_name)
    if want is None:
        raise VerifyError("missing_checksum", "The release's checksum file doesn't list the download.")
    if sha256_file(zip_path) != want:
        raise VerifyError("checksum_mismatch", "The download failed verification (checksum mismatch).")


# ----------------------------------------------------------------------------- download (2.3)


class DownloadError(Exception):
    pass


class Cancelled(Exception):
    pass


def _host_ok(url: str) -> bool:
    test = _test_base()
    if test and url.startswith(test):
        return True
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname in DOWNLOAD_HOSTS and not parts.username


def download(url: str, dest: Path, *, transport: httpx.BaseTransport | None = None,
             cancel: threading.Event | None = None,
             on_progress: Callable[[int, int | None], None] | None = None) -> Path:
    """Stream ``url`` to ``dest``. Redirects only to GitHub's download hosts.

    A failed or cancelled download leaves no file behind.
    """
    part = dest.with_name(dest.name + ".part")
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        with httpx.Client(transport=transport, follow_redirects=False, timeout=httpx.Timeout(30.0, read=60.0),
                          headers={"User-Agent": USER_AGENT, "Accept": "application/octet-stream"}) as client:
            for _ in range(MAX_REDIRECTS + 1):
                if not _host_ok(url):
                    raise DownloadError(f"Refused to download from {urlsplit(url).hostname or url}")
                with client.stream("GET", url) as resp:
                    if resp.is_redirect:
                        url = urljoin(url, resp.headers.get("location", ""))
                        continue
                    if resp.status_code != 200:
                        raise DownloadError(f"GitHub returned HTTP {resp.status_code}")
                    total = int(resp.headers.get("content-length") or 0) or None
                    done = 0
                    with open(part, "wb") as f:
                        for chunk in resp.iter_bytes(CHUNK):
                            if cancel is not None and cancel.is_set():
                                raise Cancelled()
                            f.write(chunk)
                            done += len(chunk)
                            if on_progress:
                                on_progress(done, total)
                    if total is not None and done != total:
                        raise DownloadError("The download was cut off")
                os.replace(part, dest)
                return dest
            raise DownloadError("Too many redirects")
    except httpx.HTTPError as e:
        raise DownloadError(f"Couldn't download the update ({type(e).__name__})") from e
    finally:
        part.unlink(missing_ok=True)


# ----------------------------------------------------------------------------- staging (2.4)


def _unsafe(name: str) -> bool:
    n = name.replace("\\", "/")
    if n.startswith("/") or re.match(r"^[A-Za-z]:", n):
        return True
    return ".." in PurePosixPath(n).parts


def extract_safely(zip_path: Path, dest: Path) -> Path:
    """Extract a release zip into ``dest``; returns the staged sf6_tracker.exe.

    Rejects absolute paths and ``..`` entries (zip-slip) and requires
    sf6_tracker/sf6_tracker.exe.
    """
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    root = dest.resolve()
    try:
        with zipfile.ZipFile(zip_path) as zf:
            for info in zf.infolist():
                target = (dest / info.filename.replace("\\", "/")).resolve()
                if _unsafe(info.filename) or (target != root and root not in target.parents):
                    raise VerifyError("unsafe_archive", f"The download contains an unsafe path: {info.filename}")
            zf.extractall(dest)
    except zipfile.BadZipFile as e:
        shutil.rmtree(dest, ignore_errors=True)
        raise VerifyError("bad_archive", "The download isn't a valid zip file.") from e
    except VerifyError:
        shutil.rmtree(dest, ignore_errors=True)
        raise
    exe = dest / APP_DIR / EXE_NAME
    if not exe.is_file():
        shutil.rmtree(dest, ignore_errors=True)
        raise VerifyError("missing_exe", "The download doesn't contain the app.")
    return exe


# ----------------------------------------------------------------------------- capability (2.5)


def is_frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def install_dir() -> Path | None:
    """The folder the packaged app runs from, or None in a dev checkout."""
    return Path(sys.executable).resolve().parent if is_frozen() else None


def _writable(folder: Path) -> bool:
    probe = folder / f".sf6_tracker-update-probe-{os.getpid()}"
    try:
        probe.write_bytes(b"")
        probe.unlink()
        return True
    except OSError:
        return False


def self_update_capability(folder: Path | None, frozen: bool) -> tuple[bool, str | None]:
    """Whether the app can replace its own folder (design D6), with a reason when not."""
    if not frozen or folder is None:
        return False, "In-app updates work only in the installed app."
    for d in (folder, folder.parent):
        if not _writable(d):
            return False, f"The app's folder can't be updated in place ({d} isn't writable)."
    return True, None


# ----------------------------------------------------------------------------- results


def updates_dir(paths: DataPaths) -> Path:
    return paths.root / "updates"


def last_update_file(paths: DataPaths) -> Path:
    return updates_dir(paths) / "last_update.json"


def record_last_update(paths: DataPaths, frm: str, to: str, ok: bool, detail: str | None = None) -> None:
    f = last_update_file(paths)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps({"from": frm, "to": to, "ok": ok, "detail": detail, "at": int(time.time()),
                             "notified": ok}), encoding="utf-8")


def read_last_update(paths: DataPaths) -> dict[str, Any] | None:
    try:
        data = json.loads(last_update_file(paths).read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def take_failed_notice(paths: DataPaths) -> dict[str, Any] | None:
    """A failed update not yet reported to the user; marks it reported (shown once)."""
    data = read_last_update(paths)
    if not data or data.get("ok") or data.get("notified"):
        return None
    data["notified"] = True
    try:
        last_update_file(paths).write_text(json.dumps(data), encoding="utf-8")
    except OSError:
        pass
    return data


def finish_update(paths: DataPaths, folder: Path | None, from_version: str, to_version: str = __version__) -> None:
    """After a successful relaunch (--after-update): record it and remove the backup folder.

    The running version's download folder is kept: ``apply-update`` is still
    running from it for its rollback watch. The next normal launch removes it.
    """
    record_last_update(paths, from_version, to_version, True)
    if folder is not None:
        for old in folder.parent.glob(f"{folder.name}.old-*"):
            shutil.rmtree(old, ignore_errors=True)
    cleanup_downloads(paths, keep_current=True)


def cleanup_downloads(paths: DataPaths, current: str = __version__, *, keep_current: bool = False) -> None:
    """Remove download folders of versions up to the running one (best effort; skips files in use)."""
    from .updates import parse_version

    cur = parse_version(current)
    for d in updates_dir(paths).glob("v*"):
        v = parse_version(d.name)
        if not d.is_dir() or v is None or cur is None or v > cur or (keep_current and v == cur):
            continue
        shutil.rmtree(d, ignore_errors=True)


# ----------------------------------------------------------------------------- installer (state machine)


class AlreadyRunning(Exception):
    pass


class Installer:
    """Downloads, verifies and stages one release at a time; publishes ``update_progress``."""

    def __init__(self, paths: DataPaths, bus, *, transport: httpx.BaseTransport | None = None,
                 public_key: str | None = None, on_ready: Callable[[Path, str], None] | None = None):
        self.paths = paths
        self.bus = bus
        self._transport = transport
        self._public_key = public_key or release_key.PUBLIC_KEY
        self.on_ready = on_ready
        self._lock = threading.Lock()
        self._cancel = threading.Event()
        self._thread: threading.Thread | None = None
        self._state: dict[str, Any] = self._idle()
        self._last_publish = 0.0
        self.staged_exe: Path | None = None

    @staticmethod
    def _idle() -> dict[str, Any]:
        return {"state": "idle", "version": None, "progress": None, "error": None, "error_kind": None}

    def state(self) -> dict[str, Any]:
        with self._lock:
            return dict(self._state, progress=dict(self._state["progress"]) if self._state["progress"] else None)

    def _set(self, **kw) -> None:
        with self._lock:
            self._state.update(kw)
        self.bus.publish("update_progress", self.state())

    @property
    def running(self) -> bool:
        return self.state()["state"] in ("downloading", "verifying")

    def start(self, assets: ReleaseAssets) -> None:
        with self._lock:
            if self._state["state"] in ("downloading", "verifying", "ready"):
                raise AlreadyRunning()
            self._cancel.clear()
            self._state = dict(self._idle(), state="downloading", version=assets.version,
                               progress={"done": 0, "total": None})
        self.bus.publish("update_progress", self.state())
        self._thread = threading.Thread(target=self._run, args=(assets,), name="update-install", daemon=True)
        self._thread.start()

    def cancel(self) -> bool:
        if not self.running:
            return False
        self._cancel.set()
        return True

    def join(self, timeout: float | None = None) -> None:
        if self._thread:
            self._thread.join(timeout)

    def _progress(self, done: int, total: int | None) -> None:
        now = time.monotonic()
        if now - self._last_publish >= 0.2 or (total and done >= total):
            self._last_publish = now
            self._set(progress={"done": done, "total": total})

    def _run(self, a: ReleaseAssets) -> None:
        folder = updates_dir(self.paths) / f"v{a.version}"
        try:
            if folder.exists():
                shutil.rmtree(folder)
            if not a.sig_url:
                raise VerifyError("unsigned", "This release isn't signed, so it can't be installed from the app.")
            kw = {"transport": self._transport, "cancel": self._cancel}
            sums = download(a.sums_url, folder / SUMS_NAME, **kw).read_bytes()
            sig = download(a.sig_url, folder / SIG_NAME, **kw).read_bytes()
            # Check the signature before spending 25 MB on a release we'd refuse anyway.
            if not signing.verify(sums, sig, self._public_key):
                raise VerifyError("bad_signature", "The release's signature isn't valid, so it wasn't installed.")
            zip_path = download(a.zip_url, folder / a.zip_name, on_progress=self._progress, **kw)
            self._set(state="verifying")
            verify_download(zip_path, sums, sig, a.zip_name, self._public_key)
            exe = extract_safely(zip_path, folder / "staged")
            zip_path.unlink(missing_ok=True)
        except Cancelled:
            shutil.rmtree(folder, ignore_errors=True)
            log.info("Update to %s cancelled", a.version)
            self._set(**self._idle())
            return
        except (DownloadError, VerifyError, OSError) as e:
            shutil.rmtree(folder, ignore_errors=True)
            kind = getattr(e, "kind", "offline" if isinstance(e, DownloadError) else "disk")
            msg = f"Couldn't save the update ({e})" if isinstance(e, OSError) else str(e)
            log.warning("Update to %s failed (%s): %s", a.version, kind, msg)
            self._set(state="failed", error=msg, error_kind=kind, progress=None)
            return
        self.staged_exe = exe
        log.info("Update %s downloaded, verified and staged at %s", a.version, exe)
        self._set(state="ready", progress=None)
        if self.on_ready:
            self.on_ready(exe, a.version)
