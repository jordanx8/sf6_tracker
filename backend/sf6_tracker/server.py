"""FastAPI app: the local API plus the built React frontend."""

from __future__ import annotations

import logging
import sys
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any, Literal, Protocol

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, regional
from .codes import BATTLE_TYPE_LABELS
from .db import connect, current_phase, open_store
from .events import EventBus, sse_stream
from .friends import FriendsCache
from .lpp6_import import Lpp6ImportError, run_import
from .paths import DataPaths, default_lpp6_dir
from .settings import Settings
from .stats import monitor as monitor_stats
from .stats import seasons as season_stats
from .stats import winrates
from .stats.battlelog import ViewMode, battle_log
from .stats.filters import Filters
from .stats.points import PointType, point_history
from .selfupdate import AlreadyRunning
from .updates import CannotInstall, UpdateChecker

log = logging.getLogger(__name__)


class SyncControl(Protocol):
    def status(self) -> dict[str, Any]: ...
    def refresh(self) -> None: ...
    def start_login(self) -> None: ...
    def fetch_friends(self) -> dict[str, Any]: ...


class NoSync:
    """Used when the sync worker is disabled (tests, ``serve --no-sync``)."""

    def status(self) -> dict[str, Any]:
        return {"state": "disabled", "logged_in": False, "fighter_id": None, "last_success_at": None,
                "last_error": None, "next_run_at": None}

    def refresh(self) -> None:
        pass

    def start_login(self) -> None:
        pass

    def fetch_friends(self) -> dict[str, Any]:
        from .buckler.client import NotLoggedIn

        raise NotLoggedIn("disabled")


# ----------------------------------------------------------------------------- request bodies


class BattleLogRequest(BaseModel):
    filters: Filters = Field(default_factory=Filters)
    mode: ViewMode = ViewMode.MATCHES
    page: int = 0
    page_size: int = 100


class FilterRequest(BaseModel):
    filters: Filters = Field(default_factory=Filters)


class PointsRequest(BaseModel):
    filters: Filters = Field(default_factory=Filters)
    point_type: PointType = PointType.LP


class ImportRequest(BaseModel):
    path: str


def frontend_dir() -> Path | None:
    """Built frontend: bundled next to the exe, or frontend/dist in a checkout."""
    candidates = []
    if getattr(sys, "frozen", False):
        candidates.append(Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent)) / "frontend")
    candidates.append(Path(__file__).resolve().parents[2] / "frontend" / "dist")
    for c in candidates:
        if (c / "index.html").is_file():
            return c
    return None


def create_app(paths: DataPaths, *, sync: SyncControl | None = None, bus: EventBus | None = None,
               settings: Settings | None = None, app_started_at: int | None = None,
               static_dir: Path | None = None, updates: UpdateChecker | None = None,
               time_format: dict[str, Any] | None = None, friends: FriendsCache | None = None) -> FastAPI:
    conn = open_store(paths.db)  # runs migrations once
    conn.close()

    app = FastAPI(title="SF6 Tracker", version=__version__)
    app.state.paths = paths
    app.state.bus = bus or EventBus()
    app.state.settings = settings or Settings(paths.settings)
    app.state.sync = sync or NoSync()
    app.state.started_at = app_started_at or int(time.time())
    # Read once at startup: the user's Windows clock style and date order (time-format spec).
    app.state.time_format = time_format if time_format is not None else regional.time_format()
    app.state.updates = updates or UpdateChecker(app.state.settings, app.state.bus, paths=paths)
    # Fetched only when the Friends screen asks, reused for 5 minutes (friends-list spec).
    app.state.friends = friends or FriendsCache(app.state.sync.fetch_friends)

    def db() -> Iterator:
        c = connect(paths.db)
        try:
            yield c
        finally:
            c.close()

    # ------------------------------------------------------------------- meta

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        return {"ok": True, "version": __version__}

    @app.get("/api/meta")
    def meta(c=Depends(db)) -> dict[str, Any]:
        chars = [dict(r) for r in c.execute("SELECT * FROM character ORDER BY alpha")]
        count = c.execute("SELECT COUNT(*) FROM battle").fetchone()[0]
        return {
            "version": __version__,
            "characters": chars,
            "battle_types": [{"id": int(k), "label": v} for k, v in BATTLE_TYPE_LABELS.items()],
            "current_phase": current_phase(c, int(time.time())),
            "battle_count": count,
            "app_started_at": app.state.started_at,
            "time_format": app.state.time_format,
        }

    # ------------------------------------------------------------------- analytics

    @app.post("/api/battles")
    def battles(req: BattleLogRequest, c=Depends(db)) -> dict[str, Any]:
        return battle_log(c, req.filters, req.mode, req.page, req.page_size)

    @app.post("/api/winrates/{kind}")
    def winrate(kind: Literal["characters", "league", "trend", "hour", "matchups"], req: FilterRequest,
                c=Depends(db)) -> Any:
        fn = {
            "characters": winrates.by_opponent_character,
            "league": winrates.by_league,
            "trend": winrates.daily_trend,
            "hour": winrates.by_hour,
            "matchups": winrates.matchup_grid,
        }[kind]
        return fn(c, req.filters)

    @app.post("/api/points")
    def points(req: PointsRequest, c=Depends(db)) -> dict[str, Any]:
        return point_history(c, req.filters, req.point_type)

    # ------------------------------------------------------------------- monitor

    @app.get("/api/monitor")
    def monitor(battle_type: int | None = 1, session_start: int | None = None, c=Depends(db)) -> dict[str, Any]:
        if session_start is None:
            session_start = app.state.settings.get()["monitor"].get("session_start") or app.state.started_at
        return monitor_stats.monitor(c, session_start, battle_type or None)

    # ------------------------------------------------------------------- seasons

    @app.get("/api/seasons")
    def seasons(c=Depends(db)) -> dict[str, Any]:
        return season_stats.phases(c)

    @app.get("/api/seasons/{phase_id}")
    def season(phase_id: int, c=Depends(db)) -> dict[str, Any]:
        return season_stats.phase_detail(c, phase_id)

    # ------------------------------------------------------------------- friends

    @app.get("/api/friends")
    def friends_list(refresh: bool = False, c=Depends(db)) -> dict[str, Any]:
        return app.state.friends.get(c, refresh=refresh)

    # ------------------------------------------------------------------- settings

    @app.get("/api/settings")
    def get_settings() -> dict[str, Any]:
        return app.state.settings.get()

    @app.patch("/api/settings")
    def patch_settings(patch: dict[str, Any]) -> dict[str, Any]:
        data = app.state.settings.update(patch)
        app.state.bus.publish("settings_changed", {})
        return data

    # ------------------------------------------------------------------- import

    @app.get("/api/import/status")
    def import_status(c=Depends(db)) -> dict[str, Any]:
        last = c.execute("SELECT * FROM import_log ORDER BY id DESC LIMIT 1").fetchone()
        default = default_lpp6_dir()
        return {
            "battle_count": c.execute("SELECT COUNT(*) FROM battle").fetchone()[0],
            "default_path": str(default) if default else None,
            "last_import": dict(last) if last else None,
        }

    @app.post("/api/import")
    def do_import(req: ImportRequest, c=Depends(db)) -> dict[str, Any]:
        try:
            summary = run_import(c, req.path, paths.backups)
        except Lpp6ImportError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        app.state.bus.publish("data_changed", {"reason": "import"})
        return summary.to_dict()

    # ------------------------------------------------------------------- sync

    @app.get("/api/sync/status")
    def sync_status() -> dict[str, Any]:
        return app.state.sync.status()

    @app.post("/api/sync/refresh")
    def sync_refresh() -> dict[str, Any]:
        app.state.sync.refresh()
        return app.state.sync.status()

    @app.post("/api/sync/login")
    def sync_login() -> dict[str, Any]:
        app.state.sync.start_login()
        return app.state.sync.status()

    # ------------------------------------------------------------------- updates

    @app.get("/api/update")
    def update_status() -> dict[str, Any]:
        return app.state.updates.status()

    @app.post("/api/update/install")
    def update_install() -> dict[str, Any]:
        try:
            app.state.updates.install()
        except AlreadyRunning as e:
            raise HTTPException(status_code=409, detail="An update is already being installed") from e
        except CannotInstall as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        return app.state.updates.status()

    @app.delete("/api/update/install")
    def update_cancel() -> dict[str, Any]:
        app.state.updates.cancel_install()
        return app.state.updates.status()

    # ------------------------------------------------------------------- events

    @app.get("/api/events")
    async def events(request: Request) -> StreamingResponse:
        return StreamingResponse(
            sse_stream(app.state.bus, request.is_disconnected),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    static = static_dir or frontend_dir()
    if static is not None:
        app.mount("/", StaticFiles(directory=static, html=True), name="frontend")
    return app


def serve_dev(paths: DataPaths, port: int = 8765, sync: bool = True) -> int:
    import uvicorn

    from .logging_setup import setup_logging

    setup_logging(paths)
    bus = EventBus()
    settings = Settings(paths.settings)
    worker = None
    if sync:
        from .buckler.sync import SyncWorker

        worker = SyncWorker(paths, bus, settings)
        worker.start()
    updates = UpdateChecker(settings, bus, paths=paths)
    app = create_app(paths, sync=worker, bus=bus, settings=settings, updates=updates)
    updates.start()  # once, at launch
    try:
        uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
    finally:
        if worker:
            worker.stop()
    return 0
