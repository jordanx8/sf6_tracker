"""Desktop launcher: local API server + sync worker + a native pywebview window."""

from __future__ import annotations

import ctypes
import logging
import os
import socket
import sys
import threading
import time
import webbrowser

import httpx

from .events import EventBus
from .logging_setup import setup_logging
from .paths import DataPaths
from .settings import Settings

log = logging.getLogger(__name__)

WINDOW_TITLE = "SF6 Tracker"
MUTEX_NAME = "Local\\SF6TrackerSingleInstance"
WEBVIEW2_URL = "https://developer.microsoft.com/microsoft-edge/webview2/"
WEBVIEW2_CLIENT = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
SIMULATE_NO_WEBVIEW2 = "SF6_TRACKER_SIMULATE_NO_WEBVIEW2"
ERROR_ALREADY_EXISTS = 183


# ----------------------------------------------------------------------------- single instance


class SingleInstance:
    """A named Windows mutex; ``acquired`` is False if another instance holds it."""

    def __init__(self, name: str = MUTEX_NAME):
        self.handle = None
        self.acquired = True
        if sys.platform != "win32":
            return
        kernel32 = ctypes.windll.kernel32
        self.handle = kernel32.CreateMutexW(None, False, name)
        self.acquired = kernel32.GetLastError() != ERROR_ALREADY_EXISTS

    def release(self) -> None:
        if self.handle:
            ctypes.windll.kernel32.CloseHandle(self.handle)
            self.handle = None


def focus_existing_window(title: str = WINDOW_TITLE) -> bool:
    if sys.platform != "win32":
        return False
    user32 = ctypes.windll.user32
    hwnd = user32.FindWindowW(None, title)
    if not hwnd:
        return False
    SW_RESTORE = 9
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    user32.SetForegroundWindow(hwnd)
    return True


# ----------------------------------------------------------------------------- WebView2


def webview2_installed() -> bool:
    if os.environ.get(SIMULATE_NO_WEBVIEW2):
        return False
    if sys.platform != "win32":
        return True
    import winreg

    keys = [
        (winreg.HKEY_LOCAL_MACHINE, rf"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}"),
        (winreg.HKEY_LOCAL_MACHINE, rf"SOFTWARE\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}"),
        (winreg.HKEY_CURRENT_USER, rf"Software\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}"),
    ]
    for root, key in keys:
        try:
            with winreg.OpenKey(root, key) as k:
                version, _ = winreg.QueryValueEx(k, "pv")
                if version and version != "0.0.0.0":
                    return True
        except OSError:
            continue
    return False


def message_box(text: str, title: str = WINDOW_TITLE, yes_no: bool = False) -> bool:
    """Native message box. Returns True for OK/Yes."""
    if sys.platform != "win32":
        print(text, file=sys.stderr)
        return False
    MB_OK, MB_YESNO, MB_ICONWARNING, IDYES, IDOK = 0x0, 0x4, 0x30, 6, 1
    flags = (MB_YESNO if yes_no else MB_OK) | MB_ICONWARNING
    res = ctypes.windll.user32.MessageBoxW(None, text, title, flags)
    return res in (IDYES, IDOK)


def require_webview2() -> bool:
    if webview2_installed():
        return True
    if message_box(
        "SF6 Tracker needs the Microsoft Edge WebView2 Runtime, which is not installed on this PC.\n\n"
        "Open the Microsoft download page now?",
        yes_no=True,
    ):
        webbrowser.open(WEBVIEW2_URL)
    return False


# ----------------------------------------------------------------------------- server


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_healthy(url: str, timeout: float = 20.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if httpx.get(f"{url}/api/health", timeout=1.0).status_code == 200:
                return True
        except httpx.HTTPError:
            pass
        time.sleep(0.1)
    return False


def is_allowed_url(url) -> bool:
    from .updates import RELEASE_PAGE_PREFIX

    return (
        isinstance(url, str)
        and url.startswith(RELEASE_PAGE_PREFIX)
        and not any(ch.isspace() for ch in url)
    )


class JsApi:
    """Functions exposed to the React UI as ``window.pywebview.api``."""

    def __init__(self) -> None:
        self._window = None  # private: pywebview must not introspect the native window

    def open_url(self, url):
        """Open a GitHub page in the system browser (update notice "Download")."""
        if not is_allowed_url(url):
            log.warning("Refused to open non-GitHub URL")
            return False
        webbrowser.open(url)
        return True

    def pick_folder(self):
        import webview

        if self._window is None:
            return None
        result = self._window.create_file_dialog(webview.FileDialog.FOLDER)
        return result[0] if result else None


def run_desktop(paths: DataPaths, after_update: str | None = None) -> int:
    instance = SingleInstance()
    if not instance.acquired:
        focus_existing_window()
        return 0
    try:
        return _run(paths, after_update)
    finally:
        instance.release()


def hand_off(paths: DataPaths, staged_exe, version: str, *, launcher=None, pid: int | None = None) -> list[str]:
    """Start the staged build's ``apply-update`` (design D4 step 1); returns the command used."""
    from . import __version__, apply_update, selfupdate

    target = selfupdate.install_dir()
    if target is None:
        raise RuntimeError("not running from an installed app")
    cmd = apply_update.handoff_command(staged_exe, target, pid or os.getpid(), __version__, version, paths.root)
    (launcher or apply_update.launch)(cmd)
    return cmd


def startup_cleanup(paths: DataPaths, after_update: str | None) -> None:
    """Remove finished update downloads; right after an update keep the running version's
    folder, which apply-update is still running from (design D5)."""
    from . import selfupdate

    try:
        selfupdate.cleanup_downloads(paths, keep_current=bool(after_update))
    except OSError:
        log.warning("Couldn't clean up update downloads", exc_info=True)


def _run(paths: DataPaths, after_update: str | None = None) -> int:
    setup_logging(paths)
    if not require_webview2():
        return 1
    startup_cleanup(paths, after_update)

    import uvicorn
    import webview

    from .buckler.sync import SyncWorker
    from .server import create_app

    bus = EventBus()
    settings = Settings(paths.settings)
    worker = SyncWorker(paths, bus, settings)
    from . import selfupdate
    from .updates import UpdateChecker

    window_ref: dict = {}

    def on_ready(staged_exe, version):
        # Hand off to the new build, then close: apply-update waits for this process to exit.
        try:
            hand_off(paths, staged_exe, version)
        except Exception:
            log.exception("Couldn't start the update")
            return
        time.sleep(1.0)  # let the UI show "Restarting..."
        if window_ref.get("window") is not None:
            window_ref["window"].destroy()

    installer = selfupdate.Installer(paths, bus, on_ready=on_ready)
    updates = UpdateChecker(settings, bus, paths=paths, installer=installer)
    app = create_app(paths, sync=worker, bus=bus, settings=settings, updates=updates)

    port = free_port()
    url = f"http://127.0.0.1:{port}"
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning",
                                           log_config=None))
    server_thread = threading.Thread(target=server.run, name="api-server", daemon=True)
    server_thread.start()
    if not wait_healthy(url):
        message_box("SF6 Tracker could not start its local server. See the log in\n" + str(paths.logs))
        return 1
    worker.start()
    updates.start()  # once, at launch (design D3)
    log.info("SF6 Tracker started on %s", url)

    win = settings.get()["window"]
    api = JsApi()
    window = webview.create_window(
        WINDOW_TITLE,
        url,
        width=win.get("width") or 1600,
        height=win.get("height") or 1000,
        x=win.get("x"),
        y=win.get("y"),
        min_size=(1100, 700),
        maximized=bool(win.get("maximized")),
        background_color="#141414",
        js_api=api,
        text_select=True,
    )
    api._window = window
    window_ref["window"] = window
    geometry: dict = {}

    def on_loaded():
        # The relaunched version reached its UI: the update worked (design D5).
        if after_update and not window_ref.get("finished"):
            window_ref["finished"] = True
            try:
                selfupdate.finish_update(paths, selfupdate.install_dir(), after_update)
                log.info("Updated from v%s", after_update)
            except OSError:
                log.warning("Couldn't record the finished update", exc_info=True)

    def on_resized(width, height):
        geometry.update(width=width, height=height)

    def on_moved(x, y):
        geometry.update(x=x, y=y)

    def on_maximized():
        geometry["maximized"] = True

    def on_restored():
        geometry["maximized"] = False

    window.events.resized += on_resized
    window.events.moved += on_moved
    window.events.maximized += on_maximized
    window.events.restored += on_restored
    window.events.loaded += on_loaded

    try:
        webview.start(gui="edgechromium", private_mode=False,
                      storage_path=str(paths.root / "webview"))
    finally:
        if geometry:
            if geometry.get("maximized"):
                settings.update({"window": {"maximized": True}})
            else:
                settings.update({"window": {**{k: v for k, v in geometry.items() if v is not None},
                                            "maximized": False}})
        worker.stop()
        server.should_exit = True
        server_thread.join(timeout=5)
        log.info("SF6 Tracker stopped")
    return 0
