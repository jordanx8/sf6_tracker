"""Interactive CAPCOM ID login in an ordinary embedded Edge (WebView2) window.

The user logs in on Capcom's own page, including any verification it shows.
We never see, store or auto-fill credentials. The window is a normal WebView2
browser (the same engine as the app window), not an automation-controlled
browser. Once Buckler shows a logged-in user we copy that window's
streetfighter.com cookies to ``browser-profile/session.json`` and close it.

A pywebview window must own its process's main thread, so the login window
runs in a child process (``sf6_tracker login``). ``interactive_login`` starts
it and waits for it to finish; this works from the desktop app, ``serve`` and
the CLI alike.
"""

from __future__ import annotations

import json
import logging
import os
import subprocess
import sys
import threading
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from ..paths import DataPaths
from .client import BASE, LOGIN_URL

log = logging.getLogger(__name__)

SESSION_FILE = "session.json"
LOGIN_TIMEOUT_SEC = 15 * 60
COOKIE_DOMAIN = "streetfighter.com"
LOGIN_WINDOW_TITLE = "Log in to Buckler - SF6 Tracker"

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_CANCELLED = 3

# Returns the logged-in user as JSON. Buckler's home page is not rendered per
# user (its loginUser has only a "flg" field), so when the page itself does not
# name the user we ask Buckler for the profile page data of a known short id
# (from the imported history, or a profile link on the page) from inside this
# same window and read loginUser from that.
_LOGIN_USER_JS = """(function () {
  try {
    var el = document.getElementById('__NEXT_DATA__');
    if (!el) return JSON.stringify({ probe: 'no-next-data' });
    var nd = JSON.parse(el.textContent);
    var common = (nd.props && nd.props.pageProps && nd.props.pageProps.common) || {};
    var lu = common.loginUser;
    if (lu && lu.shortId) return JSON.stringify(lu);
    var sid = %SID%;
    if (!sid) {
      var links = Array.prototype.slice.call(document.querySelectorAll('a[href*="/profile/"]'));
      for (var i = 0; i < links.length && !sid; i++) {
        var m = (links[i].getAttribute('href') || '').match(/profile\\/(\\d{6,})/);
        if (m) sid = m[1];
      }
    }
    if (!sid) return JSON.stringify({ probe: 'no-sid', flg: lu ? lu.flg : null });
    // Synchronous request: pywebview's evaluate_js does not await promises.
    var x = new XMLHttpRequest();
    x.open('GET', '/6/buckler/_next/data/' + nd.buildId + '/en/profile/' + sid + '/play.json?sid=' + sid, false);
    x.send();
    if (x.status !== 200) return JSON.stringify({ probe: 'http-' + x.status });
    var d = JSON.parse(x.responseText);
    var u = d && d.pageProps && d.pageProps.common && d.pageProps.common.loginUser;
    return JSON.stringify(u && u.shortId ? u : { probe: 'not-logged-in', flg: u ? u.flg : null });
  } catch (e) { return JSON.stringify({ probe: 'error', message: String(e) }); }
})()"""


def known_short_id(paths: DataPaths) -> int | None:
    """The user's short id from imported/synced history, or the LPP6 install, if any."""
    if not paths.db.exists():
        from ..paths import default_lpp6_dir

        lpp6 = default_lpp6_dir()
        if lpp6 is not None:
            import re

            for f in (lpp6 / "user").glob("lpp_*.db"):
                m = re.fullmatch(r"lpp_(\d+)\.db", f.name)
                if m:
                    return int(m.group(1))
        return None
    try:
        from ..db import connect
        from ..profiles import my_short_id

        conn = connect(paths.db, readonly=True)
        try:
            return my_short_id(conn)
        finally:
            conn.close()
    except Exception:
        return None


def login_user_js(short_id: int | None) -> str:
    return _LOGIN_USER_JS.replace("%SID%", str(int(short_id)) if short_id else "null")


class LoginCancelled(Exception):
    pass


class LoginFailed(Exception):
    pass


@dataclass
class Session:
    cookies: list[dict[str, Any]]
    user_agent: str | None
    short_id: int
    fighter_id: str | None
    saved_at: float = field(default_factory=time.time)


def session_path(paths: DataPaths) -> Path:
    return paths.browser_profile / SESSION_FILE


def load_session(paths: DataPaths) -> Session | None:
    try:
        data = json.loads(session_path(paths).read_text(encoding="utf-8"))
        return Session(**data)
    except (OSError, ValueError, TypeError):
        return None


def save_session(paths: DataPaths, session: Session) -> None:
    p = session_path(paths)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(asdict(session)), encoding="utf-8")
    os.replace(tmp, p)


def clear_session(paths: DataPaths) -> None:
    try:
        session_path(paths).unlink()
    except FileNotFoundError:
        pass


def cookies_from_webview(cookies: list) -> list[dict[str, Any]]:
    """Convert pywebview's ``SimpleCookie`` list to plain dicts for our domain only."""
    out = []
    for jar in cookies or []:
        for name, morsel in jar.items():
            domain = morsel["domain"] or ""
            if COOKIE_DOMAIN not in domain:
                continue
            out.append({"name": name, "value": morsel.value, "domain": domain, "path": morsel["path"] or "/"})
    return out


def parse_login_user(raw: Any) -> dict[str, Any] | None:
    """Normalize the page's loginUser to {"shortId", "fighterId"}.

    pywebview JSON-encodes values returned from JS, so a JSON string may arrive
    encoded more than once; decode until we reach an object.
    """
    for _ in range(3):
        if not isinstance(raw, str):
            break
        try:
            raw = json.loads(raw)
        except ValueError:
            return None
    if not isinstance(raw, dict):
        return None
    short_id = raw.get("shortId") or raw.get("short_id")
    if not short_id:
        return None
    return {"shortId": short_id, "fighterId": raw.get("fighterId") or raw.get("fighter_id")}


# ----------------------------------------------------------------------------- child process side


def login_storage(paths: DataPaths) -> Path:
    """WebView2 profile for the login window (keeps Capcom's remember-me between logins)."""
    return paths.browser_profile / "webview"


def run_login_window(paths: DataPaths, timeout_sec: int = LOGIN_TIMEOUT_SEC) -> int:
    """Show the login window on this process's main thread. Returns an exit code."""
    import webview

    window = webview.create_window(LOGIN_WINDOW_TITLE, LOGIN_URL, width=1000, height=860, text_select=True)
    closed = threading.Event()
    window.events.closed += lambda: closed.set()
    result: dict[str, Any] = {"code": EXIT_CANCELLED}
    check_js = login_user_js(known_short_id(paths))

    def watch() -> None:
        deadline = time.monotonic() + timeout_sec
        last_url = None
        while not closed.is_set() and time.monotonic() < deadline:
            try:
                url = window.get_current_url() or ""
                if url != last_url:
                    log.info("login window at %s", url.split("?")[0])
                    last_url = url
                if url.startswith(BASE) and "/auth/" not in url:
                    raw = window.evaluate_js(check_js)
                    user = parse_login_user(raw)
                    if user:
                        log.info("login check: page reports a logged-in user")
                    else:
                        shape = raw
                        try:
                            while isinstance(shape, str):
                                shape = json.loads(shape)
                        except ValueError:
                            shape = "unparseable"
                        detail = ({k: v for k, v in shape.items() if k in ("probe", "flg", "message")}
                                  if isinstance(shape, dict) else type(shape).__name__)
                        log.info("login check: no user yet (%s)", detail)
                    if user:
                        cookies = cookies_from_webview(window.get_cookies())
                        ua = window.evaluate_js("navigator.userAgent")
                        save_session(paths, Session(cookies=cookies, user_agent=ua, short_id=int(user["shortId"]),
                                                    fighter_id=user.get("fighterId")))
                        log.info("Logged in to Buckler (%d cookies saved)", len(cookies))
                        result["code"] = EXIT_OK
                        break
            except Exception as e:  # window still loading / navigating
                log.warning("login poll failed: %s: %s", type(e).__name__, e)
            time.sleep(1)
        if not closed.is_set():
            window.destroy()

    webview.start(watch, private_mode=False, storage_path=str(login_storage(paths)))
    return result["code"]


# ----------------------------------------------------------------------------- caller side


def login_command(paths: DataPaths) -> list[str]:
    if getattr(sys, "frozen", False):
        base = [sys.executable]
    else:
        base = [sys.executable, "-m", "sf6_tracker"]
    return [*base, "--data-dir", str(paths.root), "login"]


def interactive_login(paths: DataPaths, progress: Callable[[str, float | None], None] | None = None,
                      timeout_sec: int = LOGIN_TIMEOUT_SEC) -> Session:
    """Open the login window (child process) and block until it closes."""
    before = load_session(paths)
    if progress:
        progress("Waiting for you to log in", None)
    proc = subprocess.run(login_command(paths), timeout=timeout_sec + 60,
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if proc.returncode == EXIT_CANCELLED:
        raise LoginCancelled("Login window was closed before logging in.")
    session = load_session(paths)
    if proc.returncode != EXIT_OK or session is None or (before and session.saved_at == before.saved_at):
        raise LoginFailed("The login window did not complete. Try again.")
    return session
