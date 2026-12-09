"""Friends screen: the mutual friend list, fetched on demand and cached for 5 minutes.

Nothing here runs in the background or touches the match store's tables except
to read the user's record against each friend (friends-list spec).
"""

from __future__ import annotations

import logging
import sqlite3
import threading
import time
from collections.abc import Callable
from typing import Any

import httpx

from .buckler.client import BucklerError, NotLoggedIn, SessionExpired
from .buckler.normalize import summarize_friends
from .stats.friends import head_to_head

log = logging.getLogger(__name__)

CACHE_SEC = 300


def sort_friends(friends: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Online first, then most recently played, then by name."""
    return sorted(friends, key=lambda f: (not f["online"], -(f["last_play_at"] or 0), f["fighter_id"].casefold()))


class FriendsCache:
    def __init__(self, fetch: Callable[[], dict[str, Any]], clock: Callable[[], float] = time.time):
        self._fetch = fetch
        self._clock = clock
        self._lock = threading.Lock()
        self._friends: list[dict[str, Any]] | None = None
        self._fetched_at: float | None = None

    def _load(self, refresh: bool) -> tuple[str, str | None]:
        """Refresh the cached list if needed. Returns (state, error)."""
        if not refresh and self._fetched_at is not None and self._clock() - self._fetched_at < CACHE_SEC:
            return "ok", None
        try:
            page = self._fetch()
        except NotLoggedIn as e:
            return e.state, None
        except SessionExpired:
            return "session_expired", "Session expired"
        except (httpx.ConnectError, httpx.TimeoutException) as e:
            log.info("Friend list unavailable (offline): %s", e)
            return "offline", str(e) or type(e).__name__
        except (httpx.HTTPError, BucklerError, ValueError) as e:
            log.warning("Friend list fetch failed: %s", e)
            return "error", str(e) or type(e).__name__
        self._friends = summarize_friends(page)
        self._fetched_at = self._clock()
        return "ok", None

    def get(self, conn: sqlite3.Connection, refresh: bool = False) -> dict[str, Any]:
        """The Friends screen payload. On failure, the last good list (if any) comes back with the error."""
        with self._lock:  # one Buckler request at a time, even if the screen asks twice
            state, error = self._load(refresh)
            friends = list(self._friends or [])
            fetched_at = self._fetched_at
        records = head_to_head(conn, [f["short_id"] for f in friends])
        rows = [{**f, "record": records.get(f["short_id"])} for f in friends]
        return {
            "state": state,
            "error": error,
            "fetched_at": int(fetched_at) if fetched_at is not None else None,
            "friends": sort_friends(rows),
        }
