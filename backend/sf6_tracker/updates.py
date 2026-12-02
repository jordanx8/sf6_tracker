"""Launch-time check for a newer release on GitHub, and the in-app install.

One request per app launch to GitHub's "latest release" endpoint, which
already excludes drafts and pre-releases. Failures are recorded and shown in
Settings; they never affect the app. Downloading and installing happen only
when the user clicks "Update now" (see ``selfupdate.py``).
"""

from __future__ import annotations

import logging
import os
import re
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import httpx

from . import __version__, selfupdate
from .selfupdate import ReleaseAssets

log = logging.getLogger(__name__)

DEFAULT_REPO = "jordanx8/sf6_tracker"
REPO_ENV = "SF6_TRACKER_UPDATE_REPO"
API_ENV = "SF6_TRACKER_UPDATE_API"  # tests / local fake API
USER_AGENT = "sf6-tracker-update-check"
TIMEOUT_SEC = 5.0
RELEASE_PAGE_PREFIX = "https://github.com/"

_VERSION_RE = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)$")


def parse_version(v: str | None) -> tuple[int, int, int] | None:
    m = _VERSION_RE.match((v or "").strip())
    return tuple(int(x) for x in m.groups()) if m else None  # type: ignore[return-value]


def is_newer(latest: str | None, current: str) -> bool:
    a, b = parse_version(latest), parse_version(current)
    return a is not None and b is not None and a > b


@dataclass
class UpdateStatus:
    state: str = "not_checked"  # not_checked | disabled | checking | up_to_date | available | failed
    current: str = __version__
    latest: str | None = None
    url: str | None = None
    notes: str | None = None
    published_at: str | None = None
    checked_at: float | None = None
    error: str | None = None
    # Release files for the in-app install (not part of the API payload).
    assets: ReleaseAssets | None = field(default=None, repr=False)
    asset_problem: str | None = field(default=None, repr=False)

    def to_dict(self) -> dict[str, Any]:
        out = asdict(self)
        out.pop("assets")
        out.pop("asset_problem")
        return out


def repo_name() -> str:
    return os.environ.get(REPO_ENV, DEFAULT_REPO)


def releases_url(repo: str | None = None) -> str:
    base = os.environ.get(API_ENV, "https://api.github.com").rstrip("/")
    return f"{base}/repos/{repo or repo_name()}/releases/latest"


def check_latest(current: str = __version__, *, transport: httpx.BaseTransport | None = None,
                 clock=time.time) -> UpdateStatus:
    """Ask GitHub for the latest release once. Never raises."""
    status = UpdateStatus(state="checking", current=current)
    try:
        with httpx.Client(timeout=TIMEOUT_SEC, transport=transport,
                          headers={"Accept": "application/vnd.github+json", "User-Agent": USER_AGENT}) as client:
            resp = client.get(releases_url())
        status.checked_at = clock()
        if resp.status_code == 404:
            status.state, status.error = "failed", "No public release found (is the repository public?)"
            return status
        if resp.status_code != 200:
            status.state, status.error = "failed", f"GitHub returned HTTP {resp.status_code}"
            return status
        data = resp.json()
    except (httpx.HTTPError, ValueError) as e:
        status.checked_at = clock()
        status.state, status.error = "failed", f"Couldn't reach GitHub ({type(e).__name__})"
        return status

    tag = str(data.get("tag_name") or "")
    status.latest = tag[1:] if tag.startswith("v") else tag
    url = data.get("html_url")
    status.url = url if isinstance(url, str) and url.startswith(RELEASE_PAGE_PREFIX) else None
    status.notes = data.get("body") if isinstance(data.get("body"), str) else None
    status.published_at = data.get("published_at")
    status.state = "available" if is_newer(status.latest, current) else "up_to_date"
    if status.state == "available":
        status.assets, status.asset_problem = selfupdate.parse_assets(data, status.latest, repo_name())
    return status


class CannotInstall(Exception):
    pass


class UpdateChecker:
    """Runs the check once per launch in a background thread, and starts installs on request."""

    def __init__(self, settings, bus, *, transport: httpx.BaseTransport | None = None, paths=None,
                 installer: selfupdate.Installer | None = None,
                 capability: tuple[bool, str | None] | None = None, install_folder: Path | None = None):
        self.settings = settings
        self.bus = bus
        self._transport = transport
        self._lock = threading.Lock()
        self._status = UpdateStatus()
        self._thread: threading.Thread | None = None
        self.paths = paths
        self.install_folder = install_folder if install_folder is not None else selfupdate.install_dir()
        self.capability = capability or selfupdate.self_update_capability(self.install_folder,
                                                                          selfupdate.is_frozen())
        self.installer = installer or (selfupdate.Installer(paths, bus, transport=transport) if paths else None)
        # A failed update is reported once, by the first run after it (design D5).
        self.failed_update = selfupdate.take_failed_notice(paths) if paths else None
        if self.failed_update and parse_version(self.failed_update.get("to")):
            self.failed_update["url"] = f"{RELEASE_PAGE_PREFIX}{repo_name()}/releases/tag/v{self.failed_update['to']}"

    def self_update(self) -> tuple[bool, str | None]:
        """Can the announced release be installed in-app? (False with a reason otherwise.)"""
        with self._lock:
            st = self._status
        if st.state != "available":
            return False, None
        ok, reason = self.capability
        if not ok:
            return False, reason
        if self.installer is None:
            return False, "In-app updates aren't available."
        if st.assets is None or not st.assets.signed:
            return False, st.asset_problem or "This release can't be installed from the app."
        return True, None

    def status(self) -> dict[str, Any]:
        with self._lock:
            out = self._status.to_dict()
        out["skipped_version"] = self.settings.get()["update"].get("skipped_version")
        out["can_self_update"], out["self_update_reason"] = self.self_update()
        out["install"] = self.installer.state() if self.installer else selfupdate.Installer._idle()
        out["last_update"] = selfupdate.read_last_update(self.paths) if self.paths else None
        out["failed_update"] = self.failed_update
        return out

    def install(self) -> None:
        """Start downloading and staging the announced release. Raises CannotInstall / AlreadyRunning."""
        ok, reason = self.self_update()
        if not ok:
            raise CannotInstall(reason or "There's no update to install.")
        with self._lock:
            assets = self._status.assets
        assert self.installer is not None and assets is not None
        self.installer.start(assets)

    def cancel_install(self) -> bool:
        return bool(self.installer and self.installer.cancel())

    def _set(self, status: UpdateStatus) -> None:
        with self._lock:
            self._status = status
        self.bus.publish("update_status", self.status())

    def start(self) -> None:
        """Called once at launch."""
        if self._thread is not None:
            return
        if not self.settings.get()["update"].get("check_on_launch", True):
            self._set(UpdateStatus(state="disabled"))
            return
        self._set(UpdateStatus(state="checking"))
        self._thread = threading.Thread(target=self._run, name="update-check", daemon=True)
        self._thread.start()

    def _run(self) -> None:
        result = check_latest(transport=self._transport)
        if result.state == "failed":
            log.info("Update check failed: %s", result.error)
        else:
            log.info("Update check: running %s, latest %s (%s)", result.current, result.latest, result.state)
        self._set(result)

    def join(self, timeout: float | None = None) -> None:
        if self._thread:
            self._thread.join(timeout)
