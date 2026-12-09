"""Developer tool: capture real Buckler responses for fixtures and endpoint checks.

    sf6_tracker capture-buckler [out_dir]

Logs in if needed (browser window), then saves one raw response per endpoint
to ``out_dir`` (default ``backend/tests/fixtures/buckler/raw``, which is
gitignored because it contains real names and ids). Prints which endpoints
worked and the top-level keys of each payload.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..paths import DataPaths
from .client import BucklerClient, BucklerError
from .login import interactive_login, load_session


def _shape(obj: Any, depth: int = 0) -> Any:
    if depth > 2:
        return "..."
    if isinstance(obj, dict):
        return {k: _shape(v, depth + 1) for k, v in list(obj.items())[:25]}
    if isinstance(obj, list):
        return [f"list[{len(obj)}]", _shape(obj[0], depth + 1)] if obj else []
    return type(obj).__name__


def capture(paths: DataPaths, out_dir: Path) -> int:
    out_dir.mkdir(parents=True, exist_ok=True)
    session = load_session(paths)
    if session is None:
        print("Opening the Buckler login window - log in there; it closes by itself when done.")
        session = interactive_login(paths, lambda msg, pct: print(f"  {msg}" + (f" {pct:.0f}%" if pct else "")))
    me = session.short_id
    client = BucklerClient(cookies=session.cookies, user_agent=session.user_agent)
    print(f"Build id: {client.resolve_build_id(me)}")

    play = client.play(me)
    season = (play.get("play") or {}).get("current_season_id")
    fav = (play.get("fighter_banner_info") or {}).get("favorite_character_id")
    home = (play.get("fighter_banner_info") or {}).get("home_id")
    tool = None
    if fav is not None:
        from ..db import open_store

        conn = open_store(paths.db)
        row = conn.execute("SELECT tool_name FROM character WHERE character_id = ?", (fav,)).fetchone()
        conn.close()
        tool = row[0] if row else None
    act = {}
    jobs = {
        "play": lambda: play,
        "battlelog_rank": lambda: client.battlelog(me, 1),
        "battlelog_casual": lambda: client.battlelog(me, 2),
        "battlelog_hub": lambda: client.battlelog(me, 3),
        "battlelog_custom": lambda: client.battlelog(me, 4),
        "act": lambda: act.setdefault("v", client.act_data(me, season)),
        "ranking_character": lambda: client.master_ranking(tool),
        "ranking_region": lambda: client.master_ranking(tool, home),
        "friend": lambda: client.friends(),
    }
    ok = 0
    for name, job in jobs.items():
        try:
            data = job()
        except (BucklerError, ValueError) as e:
            print(f"[FAIL] {name}: {e}")
            continue
        (out_dir / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"[ OK ] {name}: {json.dumps(_shape(data))[:300]}")
        ok += 1
    client.close()
    print(f"\nSaved {ok}/{len(jobs)} responses to {out_dir}")
    return 0 if ok else 1
