"""In-process event bus feeding the UI's Server-Sent Events stream.

``publish`` may be called from any thread (the sync worker runs in its own).
"""

from __future__ import annotations

import asyncio
import json
import threading
import time
from collections.abc import AsyncIterator, Callable
from typing import Any

HEARTBEAT_SEC = 15


class EventBus:
    def __init__(self) -> None:
        self._subs: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()
        self._lock = threading.Lock()
        self.last: dict[str, dict[str, Any]] = {}

    def publish(self, event: str, data: dict[str, Any] | None = None) -> None:
        payload = {"event": event, "data": data or {}, "at": time.time()}
        with self._lock:
            self.last[event] = payload
            subs = list(self._subs)
        for loop, q in subs:
            try:
                loop.call_soon_threadsafe(q.put_nowait, payload)
            except RuntimeError:  # loop closed
                with self._lock:
                    self._subs.discard((loop, q))

    def subscribe(self) -> tuple[asyncio.Queue, Callable[[], None]]:
        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue(maxsize=1000)
        entry = (loop, q)
        with self._lock:
            self._subs.add(entry)
            # Replay the latest sync status so a new subscriber is current.
            if "sync_status" in self.last:
                q.put_nowait(self.last["sync_status"])

        def unsubscribe() -> None:
            with self._lock:
                self._subs.discard(entry)

        return q, unsubscribe


def format_sse(payload: dict[str, Any]) -> str:
    return f"event: {payload['event']}\ndata: {json.dumps(payload['data'])}\n\n"


async def sse_stream(bus: EventBus, is_disconnected: Callable[[], Any]) -> AsyncIterator[str]:
    q, unsubscribe = bus.subscribe()
    try:
        yield ": connected\n\n"
        while True:
            if await is_disconnected():
                break
            try:
                payload = await asyncio.wait_for(q.get(), timeout=HEARTBEAT_SEC)
                yield format_sse(payload)
            except TimeoutError:
                yield ": heartbeat\n\n"
    finally:
        unsubscribe()
