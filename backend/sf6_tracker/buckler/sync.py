"""Background sync worker: polls Buckler and stores new matches."""

from __future__ import annotations

import logging
import sqlite3
import threading
import time
from collections.abc import Callable
from typing import Any

import httpx

from ..codes import BATTLE_COLUMNS, RANDOM_CHARACTER_ID, RANDOM_PICK_COLUMNS
from ..db import connect, current_phase, migrate
from ..events import EventBus
from ..paths import DataPaths
from ..profiles import load_profile, save_profile
from ..settings import Settings
from .client import BucklerClient, BucklerError, NotLoggedIn, SessionExpired
from .login import LoginCancelled, Session, clear_session, interactive_login, load_session
from .models import parse_battlelog, replay_to_battle
from .normalize import summarize_act_characters, summarize_play

log = logging.getLogger(__name__)

MAX_PAGES = 10
MAX_BACKOFF_SEC = 300
OPEN_END = 2**31 - 1  # end of a phase whose end date is not known yet
BACKFILL_TYPES = (1, 2, 3, 4)
PEAK_REFRESH_SEC = 600  # current phase's highest MR: at most every 10 minutes
CLOSED_PEAKS_PER_CYCLE = 2  # older phases: a couple per cycle, best effort
ROTATING_TYPES = (2, 3, 4)  # Casual, Hub, Custom: one of them per cycle, Ranked every cycle


# ----------------------------------------------------------------------------- storage helpers


RANDOM_REPAIR = "random_repair"  # maintenance marker: the one full battle-log walk has run


def needs_random_repair(conn: sqlite3.Connection) -> bool:
    """Stored matches still hold the Random id and the one-time repair walk has not run yet."""
    if conn.execute("SELECT 1 FROM maintenance WHERE name = ?", (RANDOM_REPAIR,)).fetchone():
        return False
    return conn.execute(
        "SELECT 1 FROM battle WHERE player1_character_id = ? OR player2_character_id = ? LIMIT 1",
        (RANDOM_CHARACTER_ID, RANDOM_CHARACTER_ID),
    ).fetchone() is not None


def repair_random_picks(conn: sqlite3.Connection, rows: list[dict[str, Any]]) -> int:
    """Give stored matches that still hold the Random id the character actually played. Returns rows fixed."""
    fixed = 0
    conn.execute("BEGIN")
    try:
        for r in rows:
            for p in ("player1", "player2"):
                played = r.get(f"{p}_character_id")
                if not r.get(f"{p}_random_pick") or played in (None, RANDOM_CHARACTER_ID):
                    continue
                fixed += conn.execute(
                    f"UPDATE battle SET {p}_character_id = ?, {p}_random_pick = 1 "
                    f"WHERE replay_id = ? AND {p}_character_id = ?",
                    (played, r["replay_id"], RANDOM_CHARACTER_ID),
                ).rowcount
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return fixed


def known_replay_ids(conn: sqlite3.Connection, ids: list[str]) -> set[str]:
    if not ids:
        return set()
    q = f"SELECT replay_id FROM battle WHERE replay_id IN ({','.join('?' * len(ids))})"
    return {r[0] for r in conn.execute(q, ids)}


def insert_battles(conn: sqlite3.Connection, rows: list[dict[str, Any]], now: int) -> int:
    cols = list(BATTLE_COLUMNS) + list(RANDOM_PICK_COLUMNS) + ["source", "ingested_at"]
    sql = (f"INSERT INTO battle({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))}) "
           "ON CONFLICT(replay_id) DO NOTHING")
    added = 0
    conn.execute("BEGIN")
    try:
        for r in rows:
            values = [r[c] for c in BATTLE_COLUMNS] + [r.get(c, 0) for c in RANDOM_PICK_COLUMNS]
            added += conn.execute(sql, values + ["buckler", now]).rowcount
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return added


def find_my_ranking(obj: Any, short_id: int) -> dict[str, Any] | None:
    """The user's own rank in a ranking payload.

    Buckler returns it as ``master_rating_ranking.my_ranking_info`` (``order`` 0
    means not ranked in that list); otherwise search the list for the user.
    """
    mrr = obj.get("master_rating_ranking") if isinstance(obj, dict) else None
    if isinstance(mrr, dict) and isinstance(mrr.get("my_ranking_info"), dict):
        order = mrr["my_ranking_info"].get("order")
        return {"rank": order, "total": mrr.get("total_count")} if order else None
    stack = [obj]
    total = None
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            if total is None and isinstance(cur.get("total_count"), int):
                total = cur["total_count"]
            sid = (((cur.get("fighter_banner_info") or {}).get("personal_info") or {}).get("short_id"))
            if sid == short_id and "order" in cur:
                return {"rank": cur.get("order"), "total": cur.get("total_count", total)}
            stack.extend(cur.values())
        elif isinstance(cur, list):
            stack.extend(cur)
    return None


def record_phase(conn: sqlite3.Connection, season_id: int | None, now: int) -> None:
    """Make a phase Buckler reports selectable, even before the calendar knows it."""
    if season_id is None:
        return
    if conn.execute("SELECT 1 FROM phase WHERE phase_id = ?", (season_id,)).fetchone():
        return
    prev = conn.execute("SELECT MAX(end_at) FROM phase WHERE phase_id < ?", (season_id,)).fetchone()[0]
    # A previous phase with an unknown (open) end starts this one "now".
    start = (prev + 1) if prev and prev < OPEN_END and prev < now else now
    conn.execute("INSERT INTO phase(phase_id, start_at, end_at) VALUES (?, ?, ?)",
                 (season_id, min(start, now), OPEN_END))
    # The previous open-ended phase (if any) ends where this one starts.
    conn.execute("UPDATE phase SET end_at = ? WHERE phase_id < ? AND end_at >= ?", (start - 1, season_id, start))


def snapshot_from_summary(summary: dict[str, Any]) -> str:
    import json

    return json.dumps({
        "character_league_infos": [
            {
                "character_id": c.get("character_id"),
                "is_played": c.get("is_played"),
                "league_info": {k: c.get(k) for k in ("league_point", "league_rank", "master_league",
                                                      "master_rating", "master_rating_ranking")},
            }
            for c in summary.get("character_league") or []
        ]
    })


def capture_closed_phases(conn: sqlite3.Connection, me: int, previous: dict[str, Any] | None, now: int) -> list[int]:
    """Store a snapshot for each phase that has ended and has none yet.

    Uses the last profile summary captured while that phase was running - the
    user's per-character league results as of the end of the phase.
    """
    if not previous or "summary" not in previous:
        return []
    fetched_at = previous.get("fetched_at") or 0
    summary = previous["summary"]
    season = summary.get("current_season_id")
    if season is None:
        row = conn.execute("SELECT phase_id FROM phase WHERE ? BETWEEN start_at AND end_at", (fetched_at,)).fetchone()
        season = row[0] if row else None
    if season is None:
        return []
    row = conn.execute("SELECT end_at FROM phase WHERE phase_id = ?", (season,)).fetchone()
    newer_season = (load_profile(conn, me) or {}).get("summary", {}).get("current_season_id")
    ended = (row is not None and row[0] < now) or (newer_season is not None and newer_season > season)
    if not ended:
        return []
    cur = conn.execute(
        "INSERT INTO season_snapshot(season_id, type_id, mode_id, data, source, created_at, captured_at) "
        "VALUES (?, 1, 0, ?, 'buckler', NULL, ?) ON CONFLICT DO NOTHING",
        (season, snapshot_from_summary(summary), now),
    )
    return [season] if cur.rowcount else []


def parse_highest(payload: Any) -> dict[int, int]:
    """Character id -> highest MR from an act ``highest`` payload. Bad entries are skipped."""
    out: dict[int, int] = {}
    for c in _list(payload) or []:
        if not isinstance(c, dict):
            continue
        cid = c.get("character_id")
        li = c.get("league_info") if isinstance(c.get("league_info"), dict) else {}
        mr = li.get("master_rating") or c.get("master_rating") or c.get("highest_master_rating")
        if (isinstance(cid, int) and not isinstance(cid, bool) and 0 < cid < 250
                and isinstance(mr, int) and not isinstance(mr, bool) and mr > 0):
            out[cid] = max(mr, out.get(cid, 0))
    return out


def store_buckler_peaks(conn: sqlite3.Connection, season_id: int, peaks: dict[int, int], now: int) -> int:
    """Upsert Buckler peaks for a phase; returns how many changed.

    A closed phase's peak, once captured after the phase ended, is final.
    """
    rng = conn.execute("SELECT end_at FROM phase WHERE phase_id = ?", (season_id,)).fetchone()
    end_at = rng[0] if rng else OPEN_END

    def current(cid: int):
        row = conn.execute("SELECT peak_mr, source FROM phase_peak WHERE season_id = ? AND character_id = ?",
                           (season_id, cid)).fetchone()
        return tuple(row) if row else None

    changed = 0
    for cid, mr in peaks.items():
        before = current(cid)
        conn.execute(
            "INSERT INTO phase_peak(season_id, character_id, peak_mr, source, captured_at) "
            "VALUES (?, ?, ?, 'buckler', ?) "
            "ON CONFLICT(season_id, character_id) DO UPDATE SET "
            "  peak_mr = CASE WHEN phase_peak.source = 'buckler' AND phase_peak.captured_at <= ? "
            "                 THEN MAX(phase_peak.peak_mr, excluded.peak_mr) ELSE excluded.peak_mr END, "
            "  source = 'buckler', captured_at = excluded.captured_at "
            "WHERE NOT (phase_peak.source = 'buckler' AND phase_peak.captured_at > ?)",
            (season_id, cid, mr, now, end_at, end_at),
        )
        changed += current(cid) != before
    return changed


def closed_peak_final(conn: sqlite3.Connection, season_id: int) -> bool:
    """True when a Buckler peak was captured after the phase ended (never fetched again)."""
    row = conn.execute(
        "SELECT 1 FROM phase_peak pp JOIN phase p ON p.phase_id = pp.season_id "
        "WHERE pp.season_id = ? AND pp.source = 'buckler' AND pp.captured_at > p.end_at LIMIT 1",
        (season_id,)).fetchone()
    return row is not None


# ----------------------------------------------------------------------------- worker


class SyncWorker:
    def __init__(self, paths: DataPaths, bus: EventBus, settings: Settings, *,
                 client_factory: Callable[[Session], BucklerClient] | None = None,
                 login_fn: Callable[..., Session] = interactive_login,
                 clock: Callable[[], float] = time.time):
        self.paths = paths
        self.bus = bus
        self.settings = settings
        self._client_factory = client_factory or (
            lambda s: BucklerClient(cookies=s.cookies, user_agent=s.user_agent))
        self._login_fn = login_fn
        self._clock = clock
        self._lock = threading.RLock()
        self._trigger = threading.Event()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._login_thread: threading.Thread | None = None
        self._client: BucklerClient | None = None
        self._backfilled = False
        self._cycle = 0
        self._peak_at: dict[int, float] = {}  # season -> last fetch of the current phase's peak
        self._peak_tried: set[int] = set()  # closed phases attempted this run
        self.failures = 0
        self.session: Session | None = load_session(paths)
        self._status: dict[str, Any] = {
            "state": "idle" if self.session else "logged_out",
            "logged_in": self.session is not None,
            "fighter_id": self.session.fighter_id if self.session else None,
            "short_id": self.session.short_id if self.session else None,
            "last_success_at": None,
            "last_error": None,
            "next_run_at": None,
            "message": None,
            "progress": None,
            "last_added": 0,
        }

    # ------------------------------------------------------------------ public control

    def status(self) -> dict[str, Any]:
        with self._lock:
            return dict(self._status)

    def _set(self, **kw) -> None:
        with self._lock:
            self._status.update(kw)
            snapshot = dict(self._status)
        self.bus.publish("sync_status", snapshot)

    def start(self) -> None:
        self._thread = threading.Thread(target=self._run, name="buckler-sync", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._trigger.set()
        if self._thread:
            self._thread.join(timeout=5)
        if self._client:
            self._client.close()

    def refresh(self) -> None:
        self._trigger.set()

    def start_login(self) -> None:
        with self._lock:
            if self._login_thread and self._login_thread.is_alive():
                return
            self._login_thread = threading.Thread(target=self._login, name="buckler-login", daemon=True)
            self._login_thread.start()

    # ------------------------------------------------------------------ login

    def _login(self) -> None:
        self._set(state="login_in_progress", message="Opening login window", progress=None)

        def progress(msg: str, pct: float | None) -> None:
            self._set(message=msg, progress=pct)

        try:
            session = self._login_fn(self.paths, progress)
        except LoginCancelled as e:
            log.info("Login cancelled: %s", e)
            self._set(state="logged_out" if not self.session else "session_expired",
                      message="Login window closed before logging in.", progress=None)
            return
        except Exception as e:  # noqa: BLE001 - surface anything to the UI
            log.exception("Login failed")
            self._set(state="logged_out", message=f"Login failed: {e}", progress=None)
            return
        with self._lock:
            self.session = session
            if self._client:
                self._client.close()
            self._client = None
            self.failures = 0
        self._set(state="idle", logged_in=True, fighter_id=session.fighter_id, short_id=session.short_id,
                  message="Logged in", progress=None, last_error=None)
        self.refresh()

    # ------------------------------------------------------------------ loop

    def interval(self) -> int:
        return int(self.settings.get()["sync"]["interval_sec"])

    def _run(self) -> None:
        conn = connect(self.paths.db)
        migrate(conn)
        try:
            while not self._stop.is_set():
                delay = self.tick(conn)
                self._set(next_run_at=(self._clock() + delay) if delay else None)
                self._trigger.wait(timeout=delay)
                self._trigger.clear()
        finally:
            conn.close()

    def tick(self, conn: sqlite3.Connection) -> float | None:
        """Run one cycle if possible. Returns seconds until the next one (None = wait for a trigger)."""
        if self.session is None or self.status()["state"] in ("session_expired", "login_in_progress"):
            return None
        self._set(state="syncing", message="Fetching")
        try:
            added = self.run_cycle(conn)
        except SessionExpired:
            self._expire_session()
            return None
        except (httpx.HTTPError, BucklerError, ValueError) as e:
            self.failures += 1
            delay = min(self.interval() * 2 ** self.failures, MAX_BACKOFF_SEC)
            offline = isinstance(e, (httpx.ConnectError, httpx.TimeoutException))
            log.warning("Sync failed (%s): %s; retrying in %ss", type(e).__name__, e, delay)
            self._set(state="offline" if offline else "error", last_error=str(e) or type(e).__name__,
                      message="Fail fetch")
            return delay
        self.failures = 0
        self._set(state="idle", last_success_at=self._clock(), last_error=None, message="Finish fetch",
                  last_added=added)
        return self.interval()

    def _expire_session(self) -> None:
        """Buckler rejected the session: pause sync and ask the user to log in (never opens a window)."""
        log.info("Buckler session expired")
        clear_session(self.paths)
        with self._lock:
            self.session = None
            if self._client:
                self._client.close()
            self._client = None
        self._set(state="session_expired", logged_in=False, message="Session expired - log in to Buckler",
                  last_error="Session expired")

    def client(self) -> BucklerClient:
        with self._lock:
            if self._client is None:
                assert self.session is not None
                self._client = self._client_factory(self.session)
            return self._client

    def fetch_friends(self) -> dict[str, Any]:
        """The friend list page, on demand (the Friends screen) - never part of a sync cycle.

        Raises ``NotLoggedIn`` without a session and ``SessionExpired`` (after
        pausing sync, as a cycle would) when Buckler rejects it.
        """
        with self._lock:
            if self.session is None:
                raise NotLoggedIn(self._status.get("state") or "logged_out")
        try:
            return self.client().friends()
        except SessionExpired:
            self._expire_session()
            raise

    def run_cycle(self, conn: sqlite3.Connection) -> int:
        assert self.session is not None
        me = self.session.short_id
        client = self.client()
        now = int(self._clock())
        if not self._backfilled:
            kinds: tuple[int, ...] = BACKFILL_TYPES
        else:
            kinds = (1, ROTATING_TYPES[self._cycle % len(ROTATING_TYPES)])
            self._cycle += 1

        # Once, after Random picks started being stored as the fighter played: walk every page so
        # stored Random matches Buckler still lists get their real character (design D7).
        repair_walk = not self._backfilled and needs_random_repair(conn)

        new_rows: dict[str, dict[str, Any]] = {}
        random_known: list[dict[str, Any]] = []
        for kind in kinds:
            for page in range(1, MAX_PAGES + 1):
                log_page = parse_battlelog(client.battlelog(me, kind, page))
                rows = [r for r in (replay_to_battle(x, me) for x in log_page.replay_list) if r]
                ids = [r["replay_id"] for r in rows]
                known = known_replay_ids(conn, ids)
                for r in rows:
                    if r["replay_id"] not in known:
                        new_rows.setdefault(r["replay_id"], r)
                    elif r.get("player1_random_pick") or r.get("player2_random_pick"):
                        random_known.append(r)
                last = log_page.total_page is not None and page >= log_page.total_page
                if not rows or (known and not repair_walk) or last:
                    break
        added = insert_battles(conn, list(new_rows.values()), now) if new_rows else 0
        repaired = repair_random_picks(conn, random_known) if random_known else 0
        if repair_walk:
            conn.execute("INSERT OR REPLACE INTO maintenance(name, done_at) VALUES (?, ?)", (RANDOM_REPAIR, now))
            log.info("Random-pick repair walk done: %d match(es) fixed", repaired)
        self._backfilled = True

        if added or load_profile(conn, me) is None:
            self.refresh_profiles(conn, client, me, now)
        if self.refresh_peaks(conn, client, me, now) and not added:
            self.bus.publish("data_changed", {"reason": "peaks"})
        if added:
            self.bus.publish("data_changed", {"reason": "sync", "added": added})
        elif repaired:
            self.bus.publish("data_changed", {"reason": "random_repair", "repaired": repaired})
        return added

    def refresh_peaks(self, conn: sqlite3.Connection, client: BucklerClient, me: int, now: int) -> int:
        """Fetch the user's highest MR per phase (design D2). Returns rows written.

        The current phase at most every PEAK_REFRESH_SEC; each closed phase once, until a
        peak captured after it ended is stored. Failures are logged and retried later.
        """
        profile = load_profile(conn, me) or {}
        season = profile.get("summary", {}).get("current_season_id") or current_phase(conn, now)
        if season is None:
            return 0
        todo: list[int] = []
        if now - self._peak_at.get(season, 0) >= PEAK_REFRESH_SEC:
            todo.append(season)
        closed = [r[0] for r in conn.execute(
            "SELECT phase_id FROM phase p WHERE phase_id < ? AND (phase_id = ? OR EXISTS ("
            "  SELECT 1 FROM battle b WHERE b.battle_type = 1 AND b.uploaded_at BETWEEN p.start_at AND p.end_at)) "
            "ORDER BY phase_id DESC", (season, season - 1))]
        todo += [s for s in closed if s not in self._peak_tried and not closed_peak_final(conn, s)][
            :CLOSED_PEAKS_PER_CYCLE]
        written = 0
        for s in todo:
            if s == season:
                self._peak_at[s] = now
            else:
                self._peak_tried.add(s)
            try:
                act = client.act_data(me, s)
            except SessionExpired:
                raise
            except (BucklerError, httpx.HTTPError, ValueError) as e:
                log.info("Peak MR for phase %s unavailable: %s", s, e)
                continue
            peaks = parse_highest(act.get("highest") if isinstance(act, dict) else None)
            if not peaks:
                log.info("No highest MR reported for phase %s", s)
                continue
            written += store_buckler_peaks(conn, s, peaks, now)
        return written

    def refresh_profiles(self, conn: sqlite3.Connection, client: BucklerClient, me: int, now: int) -> None:
        previous = load_profile(conn, me)
        props = client.play(me)
        summary = summarize_play(props)
        ranking = self._ranking(conn, client, me, summary)
        conn.execute("BEGIN")
        try:
            save_profile(conn, me, summary, extra={"ranking": ranking}, now=now)
            record_phase(conn, summary.get("current_season_id"), now)
            captured = capture_closed_phases(conn, me, previous, now)
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        if captured:
            log.info("Captured closed-phase snapshots: %s", captured)

        latest = conn.execute(
            "SELECT player2_short_id FROM battle ORDER BY uploaded_at DESC LIMIT 1").fetchone()
        if latest and latest[0] and latest[0] != me:
            self.refresh_opponent(conn, client, latest[0], summary.get("current_season_id"), now)

    def _ranking(self, conn: sqlite3.Connection, client: BucklerClient, me: int,
                 summary: dict[str, Any]) -> list[dict[str, Any]]:
        fav = summary.get("favorite_character_id")
        league = summary.get("favorite_character_league") or {}
        out = [{"label": "All", "scope": "all", "character_id": None,
                "rank": league.get("master_rating_ranking"), "total": None}]
        if not fav or not league.get("master_rating"):
            return out
        row = conn.execute("SELECT tool_name FROM character WHERE character_id = ?", (fav,)).fetchone()
        if row is None:
            return out
        for scope, home in (("region", summary.get("home_id")), ("character", None)):
            try:
                found = find_my_ranking(client.master_ranking(row[0], home), me)
            except (BucklerError, httpx.HTTPError, ValueError) as e:
                log.info("Ranking (%s) unavailable: %s", scope, e)
                found = None
            if found:
                out.insert(0 if scope == "region" else 1, {"label": summary.get("home_name") or scope,
                                                           "scope": scope, "character_id": fav, **found})
        return out

    def refresh_opponent(self, conn, client: BucklerClient, opp: int, season: int | None, now: int) -> None:
        try:
            summary = summarize_play(client.play(opp))
        except SessionExpired:
            raise
        except (BucklerError, httpx.HTTPError, ValueError) as e:
            log.info("Opponent profile %s unavailable: %s", opp, e)
            return
        usage: list[dict[str, Any]] = []
        season = summary.get("current_season_id") or season
        if season is not None:
            for s in (season, season - 1):
                act = client.act_data(opp, s)
                usage += summarize_act_characters(s, _list(act.get("league_infos")), _list(act.get("win_rates")),
                                                  _list(act.get("highest")))
        save_profile(conn, opp, summary, extra={"character_usage": usage}, now=now)


def _list(payload: Any) -> list | None:
    """Act API payloads wrap their list in varying keys; find the first list of dicts."""
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for v in payload.values():
            if isinstance(v, list) and (not v or isinstance(v[0], dict)):
                return v
            if isinstance(v, dict):
                found = _list(v)
                if found is not None:
                    return found
    return None
