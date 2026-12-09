"""HTTP access to Buckler's Boot Camp.

Buckler is a Next.js site. Page data lives at
``/6/buckler/_next/data/<buildId>/en/<page>.json``, where ``buildId`` changes
on every deploy. LPP6 hard-coded it and broke on each redeploy; this client
reads the current id from any page's ``__NEXT_DATA__`` and re-resolves it
once whenever a data URL returns 404.
"""

from __future__ import annotations

import json
import logging
import re
import time
from collections.abc import Callable
from typing import Any

import httpx

log = logging.getLogger(__name__)

ORIGIN = "https://www.streetfighter.com"
BASE = f"{ORIGIN}/6/buckler"
LOGIN_URL = f"{BASE}/auth/loginep?redirect_url=/"
NEXT_DATA_RE = re.compile(r'<script id="__NEXT_DATA__" type="application/json"[^>]*>(.*?)</script>', re.S)
SLOW_SEC = 3.0

# Battle-log pages on Buckler, by our battle_type code. (Buckler's plain
# "battlelog" page is the Ranked log, not all types - confirmed 2026-12-01.)
BATTLELOG_KINDS: dict[int, str] = {1: "battlelog/rank", 2: "battlelog/casual", 3: "battlelog/hub",
                                   4: "battlelog/custom"}
# targetModeId for the act API: 1 = all modes, 2 = Ranked. LPP6 showed all-mode
# totals (e.g. 233 battles vs 147 Ranked for the same character), so we match it.
ACT_MODE = 1
RANKING_BASE = {"character_filter": 1, "character_id": "luke", "platform": 1, "user_status": 1, "home_filter": 1,
                "home_category_id": 0, "home_id": 0, "league_rank": 0, "page": 1, "season_type": 1}


class BucklerError(Exception):
    pass


class SessionExpired(BucklerError):
    """Buckler rejected the session; the user must log in again."""


class NotFound(BucklerError):
    pass


class NotLoggedIn(BucklerError):
    """No Buckler session to use; ``state`` is the sync state to report (logged_out, session_expired...)."""

    def __init__(self, state: str = "logged_out"):
        super().__init__(state)
        self.state = state


def _looks_logged_out(resp: httpx.Response) -> bool:
    if resp.status_code in (401, 403):
        return True
    if resp.is_redirect:
        loc = resp.headers.get("location", "")
        return "login" in loc or "/auth/" in loc
    return False


def extract_build_id(html: str) -> str:
    m = NEXT_DATA_RE.search(html)
    if not m:
        raise BucklerError("Could not find __NEXT_DATA__ on the Buckler page.")
    try:
        build_id = json.loads(m.group(1))["buildId"]
    except (ValueError, KeyError) as e:
        raise BucklerError("Buckler page data has no buildId.") from e
    return build_id


class BucklerClient:
    def __init__(self, cookies: list[dict[str, Any]] | None = None, user_agent: str | None = None,
                 transport: httpx.BaseTransport | None = None, timeout: float = 20.0,
                 on_request: Callable[[str, float, int], None] | None = None):
        headers = {"Accept-Language": "en-US,en;q=0.9"}
        if user_agent:
            headers["User-Agent"] = user_agent
        self._http = httpx.Client(headers=headers, timeout=timeout, follow_redirects=False, transport=transport)
        for c in cookies or []:
            self._http.cookies.set(c["name"], c["value"], domain=c.get("domain", ""), path=c.get("path", "/"))
        self.build_id: str | None = None
        self._on_request = on_request

    def close(self) -> None:
        self._http.close()

    # ------------------------------------------------------------------ low level

    def _get(self, url: str, params: dict[str, Any] | None = None) -> httpx.Response:
        start = time.monotonic()
        resp = self._http.get(url, params=params)
        elapsed = time.monotonic() - start
        if self._on_request:
            self._on_request(url, elapsed, resp.status_code)
        if elapsed > SLOW_SEC:
            log.warning("Slow response (%.2fs) from %s", elapsed, url)
        if _looks_logged_out(resp):
            raise SessionExpired("Buckler session expired.")
        return resp

    def resolve_build_id(self, short_id: int | None = None) -> str:
        url = f"{BASE}/en/profile/{short_id}" if short_id else f"{BASE}/en"
        resp = self._get(url)
        if resp.status_code != 200:
            raise BucklerError(f"Buckler page returned HTTP {resp.status_code}.")
        self.build_id = extract_build_id(resp.text)
        log.info("Resolved Buckler build id %s", self.build_id)
        return self.build_id

    def next_data(self, page: str, params: dict[str, Any] | None = None, short_id: int | None = None) -> dict:
        """``pageProps`` of ``/_next/data/<buildId>/en/<page>.json``, retrying once on a stale build id."""
        if self.build_id is None:
            self.resolve_build_id(short_id)
        for attempt in (1, 2):
            url = f"{BASE}/_next/data/{self.build_id}/en/{page}.json"
            resp = self._get(url, params)
            if resp.status_code == 404 and attempt == 1:
                log.info("404 for %s; re-resolving build id", page)
                old = self.build_id
                self.resolve_build_id(short_id)
                if self.build_id == old:
                    raise NotFound(f"Buckler returned 404 for {page}.")
                continue
            if resp.status_code == 404:
                raise NotFound(f"Buckler returned 404 for {page}.")
            if resp.status_code != 200:
                raise BucklerError(f"Buckler returned HTTP {resp.status_code} for {page}.")
            data = resp.json()
            props = data.get("pageProps") or {}
            redirect = props.get("__N_REDIRECT") or data.get("__N_REDIRECT")
            if redirect and ("login" in redirect or "/auth/" in redirect):
                raise SessionExpired("Buckler session expired.")
            return props
        raise NotFound(page)  # pragma: no cover

    def api(self, path: str, params: dict[str, Any] | None = None) -> Any:
        resp = self._get(f"{BASE}/api/{path.lstrip('/')}", params)
        if resp.status_code != 200:
            raise BucklerError(f"Buckler API returned HTTP {resp.status_code} for {path}.")
        return resp.json()

    # ------------------------------------------------------------------ pages

    def play(self, short_id: int) -> dict:
        return self.next_data(f"profile/{short_id}/play", {"sid": short_id}, short_id=short_id)

    def battlelog(self, short_id: int, battle_type: int = 1, page: int = 1) -> dict:
        kind = BATTLELOG_KINDS[battle_type]
        return self.next_data(f"profile/{short_id}/{kind}", {"sid": short_id, "page": page}, short_id=short_id)

    def friends(self, page: int = 1) -> dict:
        """The logged-in user's mutual friends (``fighterslist/friend``): ``friend_list[]`` of fighter banners."""
        return self.next_data("fighterslist/friend", {"page": page} if page > 1 else None)

    def _act(self, path: str, body: dict[str, Any]) -> Any:
        start = time.monotonic()
        resp = self._http.post(f"{BASE}/api/profile/play/act/{path}", json=body)
        if self._on_request:
            self._on_request(path, time.monotonic() - start, resp.status_code)
        if _looks_logged_out(resp):
            raise SessionExpired("Buckler session expired.")
        if resp.status_code != 200:
            raise BucklerError(f"Buckler act API returned HTTP {resp.status_code} for {path}.")
        return (resp.json() or {}).get("response")

    def act_data(self, short_id: int, season_id: int) -> dict[str, Any]:
        """Per-phase character data (league info, all-mode win rates, highest MR). Best effort."""
        jobs = {
            "league_infos": ("leagueinfo", {"targetShortId": short_id, "targetSeasonId": season_id,
                                            "locale": "en", "peak": False}),
            "win_rates": ("characterwinrate", {"targetShortId": short_id, "targetSeasonId": season_id,
                                               "targetModeId": ACT_MODE, "lang": "en"}),
            "highest": ("highest/master_rating_info", {"targetShortId": short_id, "targetSeasonId": season_id,
                                                       "locale": "en", "peak": True}),
        }
        out: dict[str, Any] = {}
        for key, (path, body) in jobs.items():
            try:
                out[key] = self._act(path, body)
            except SessionExpired:
                raise
            except (BucklerError, httpx.HTTPError, ValueError) as e:
                log.info("act %s for season %s unavailable: %s", path, season_id, e)
        return out

    def master_ranking(self, character_tool_name: str | None = None, home_id: int | None = None) -> dict:
        """MR ranking page props. With a character: that character's ranking (character_filter=4);
        with a home id: limited to that country/region (home_filter=3, "Specific Region")."""
        params = dict(RANKING_BASE)
        if character_tool_name:
            params.update(character_filter=4, character_id=character_tool_name)
        if home_id is not None:
            params.update(home_filter=3, home_category_id=7, home_id=home_id)
        return self.next_data("ranking/master", params)
