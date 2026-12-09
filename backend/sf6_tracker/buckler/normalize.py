"""Turn Buckler payloads into the compact "profile summary" the UI reads.

Everything here is defensive: Buckler is undocumented and changes without
notice, so missing fields become ``None`` instead of errors.
"""

from __future__ import annotations

from typing import Any


def _get(d: Any, *keys, default=None):
    for k in keys:
        if isinstance(d, dict) and k in d:
            d = d[k]
        elif isinstance(d, list) and isinstance(k, int) and -len(d) <= k < len(d):
            d = d[k]
        else:
            return default
    return d


def _league(info: dict | None) -> dict[str, Any]:
    info = info or {}
    return {
        "league_point": info.get("league_point"),
        "league_rank": info.get("league_rank"),
        "master_league": info.get("master_league"),
        "master_rating": info.get("master_rating"),
        "master_rating_ranking": info.get("master_rating_ranking"),
    }


def summarize_play(page_props: dict) -> dict[str, Any]:
    """Summary of a ``profile/<sid>/play.json`` ``pageProps`` payload."""
    banner = page_props.get("fighter_banner_info") or {}
    play = page_props.get("play") or {}
    stats = play.get("battle_stats") or {}
    personal = banner.get("personal_info") or {}
    return {
        "short_id": personal.get("short_id") or page_props.get("sid"),
        "fighter_id": personal.get("fighter_id"),
        "platform": personal.get("platform_name"),
        "home_id": banner.get("home_id"),
        "home_name": banner.get("home_name"),
        "last_play_at": banner.get("last_play_at"),
        "favorite_character_id": banner.get("favorite_character_id"),
        "favorite_character_league": _league(banner.get("favorite_character_league_info")),
        "online_status": _get(banner, "online_status_info", "online_status_data", "online_status_name"),
        "current_season_id": play.get("current_season_id"),
        "play_counts": {
            "rank": stats.get("rank_match_play_count"),
            "casual": stats.get("casual_match_play_count"),
            "hub": stats.get("battle_hub_match_play_count"),
            "custom": stats.get("custom_room_match_play_count"),
        },
        "battle_stats": stats,
        "character_league": [
            {
                "character_id": c.get("character_id"),
                "is_played": c.get("is_played"),
                **_league(c.get("league_info")),
            }
            for c in play.get("character_league_infos") or []
            if isinstance(c, dict)
        ],
        "character_win_rates": [
            {
                "character_id": c.get("character_id"),
                "battle_count": c.get("battle_count"),
                "win_count": c.get("win_count"),
            }
            for c in play.get("character_win_rates") or []
            if isinstance(c, dict) and c.get("battle_count")
        ],
    }


def summarize_act_characters(season_id: int, league_infos: list | None, win_rates: list | None,
                             highest: list | None = None) -> list[dict[str, Any]]:
    """Per-character usage for one phase (opponent "Character Usage" table).

    Combines the act API's league info (current MR/LP), character win rates
    (battles/wins) and highest MR, keyed by character id.
    """
    by_id: dict[int, dict[str, Any]] = {}

    def slot(cid):
        return by_id.setdefault(cid, {"season_id": season_id, "character_id": cid, "battle_count": 0,
                                      "win_count": 0, "master_rating": None, "max_master_rating": None,
                                      "league_point": None, "league_rank": None})

    for c in league_infos or []:
        if not isinstance(c, dict) or c.get("character_id") is None:
            continue
        s = slot(c["character_id"])
        li = _league(c.get("league_info"))
        s.update(master_rating=li["master_rating"], league_point=li["league_point"], league_rank=li["league_rank"])
    for c in win_rates or []:
        if not isinstance(c, dict) or c.get("character_id") is None:
            continue
        s = slot(c["character_id"])
        s.update(battle_count=c.get("battle_count") or 0, win_count=c.get("win_count") or 0)
    for c in highest or []:
        if not isinstance(c, dict) or c.get("character_id") is None:
            continue
        li = c.get("league_info") or {}
        slot(c["character_id"])["max_master_rating"] = (li.get("master_rating") or c.get("master_rating")
                                                        or c.get("highest_master_rating"))
    # Buckler adds summary rows (0 = all, 253/9999 = total, 254 = random); keep real characters only.
    out = [s for s in by_id.values() if s["battle_count"] and isinstance(s["character_id"], int)
           and 0 < s["character_id"] < 250]
    for s in out:
        decided = s["battle_count"]
        s["win_rate"] = round(100.0 * s["win_count"] / decided, 2) if decided else None
    return sorted(out, key=lambda s: -s["battle_count"])


OFFLINE_STATUS = 1  # Buckler's online_status for "Offline"; every other value is some kind of online


def _int(v: Any) -> int | None:
    return v if isinstance(v, int) and not isinstance(v, bool) else None


def _str(v: Any) -> str | None:
    return v if isinstance(v, str) and v else None


def friend_location(status: dict | None) -> dict[str, Any] | None:
    """Where an online friend is: a Battle Hub server or a custom room, else ``None``."""
    status = status if isinstance(status, dict) else {}
    if _str(status.get("battlehub_id")):
        return {
            "kind": "hub",
            "region": _str(status.get("battlehub_region_name")),
            "server": _str(status.get("battlehub_formated_server_no")) or (
                f"{status['battlehub_server_no']:04d}" if _int(status.get("battlehub_server_no")) else None),
        }
    if _str(status.get("custom_room_room_id")):
        return {"kind": "room", "passcode": status.get("custom_room_required_pass_code") is True}
    return None


def summarize_friend(entry: dict | None) -> dict[str, Any] | None:
    """One ``fighterslist/friend`` entry as the flat shape the Friends screen reads.

    ``None`` when the entry has no short id (nothing to key it by). The status
    name is Buckler's own text so statuses we have not seen still read right.
    """
    entry = entry if isinstance(entry, dict) else {}
    banner = entry.get("fighter_banner_info") if isinstance(entry.get("fighter_banner_info"), dict) else {}
    personal = banner.get("personal_info") if isinstance(banner.get("personal_info"), dict) else {}
    short_id = _int(personal.get("short_id"))
    if not short_id:
        return None
    status = banner.get("online_status_info") if isinstance(banner.get("online_status_info"), dict) else {}
    code = _int(status.get("online_status"))
    name = _str(_get(status, "online_status_data", "online_status_name"))
    online = code is not None and code != OFFLINE_STATUS
    league = _league(banner.get("favorite_character_league_info"))
    return {
        "short_id": short_id,
        "fighter_id": _str(personal.get("fighter_id")) or str(short_id),
        "platform": _str(personal.get("platform_name")),
        "online": online,
        "status_code": code,
        "status_name": name or ("Offline" if code == OFFLINE_STATUS else "Unknown"),
        "location": friend_location(status) if online else None,
        "last_play_at": _int(banner.get("last_play_at")),
        "friend_since": _int(entry.get("registered_at")),
        "character_id": _int(banner.get("favorite_character_id")),
        "character_name": _str(banner.get("favorite_character_name")),
        "league_point": _int(league["league_point"]),
        "master_rating": _int(league["master_rating"]),
    }


def summarize_friends(page_props: dict | None) -> list[dict[str, Any]]:
    """All usable entries of a ``fighterslist/friend`` page, in Buckler's order."""
    entries = (page_props or {}).get("friend_list") if isinstance(page_props, dict) else None
    out = [summarize_friend(e) for e in entries or [] if isinstance(e, dict)]
    return [f for f in out if f is not None]
