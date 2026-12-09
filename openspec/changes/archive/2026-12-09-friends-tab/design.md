# Design

## Context

- `BucklerClient.next_data(page, params)` already fetches Buckler page data and re-resolves the build id when it gets a 404.
- A live capture on 2026-12-09, made with the app's saved session, showed that `GET _next/data/<buildId>/en/fighterslist/friend.json` returns:
  - `pageProps.page`
  - `pageProps.friend_list[]`, where each entry has `registered_at` and a full `fighter_banner_info`, the same block as on `profile/<sid>/play.json`
- All 58 of the user's friends came back on page 1, so one request covers the screen.
- Every entry had `friendship: 3`, which is mutual friends.
- Status fields observed:
  - `online_status_info.online_status`: 1 with the name "Offline", and 2 with the name "Menu"
  - `online_status_info.online_status_data.online_status_name`: the display name
  - `battlehub_*` and `custom_room_*`: details for a Hub or custom room, all empty in this capture
- Stored matches keep the opponent's id in `battle.player2_short_id`, which is indexed as `idx_battle_p2_short`. The monitor's head-to-head already uses `record()` over `player1_result`.

## Goals / Non-Goals

**Goals:**
- One Buckler request per screen load, and none at all while the cache is fresh.
- Status shown correctly even for values we haven't seen yet.

**Non-Goals:**
- Any background polling, notifications, or presence history ("seen X ago").
- Changes to the sync cycle or its request budget.
- Hiding friend names. The opponent-name toggle applies to the monitor only.

## Decisions

### Fetch on demand in the backend, with a 5-minute in-memory cache
- The backend endpoint `GET /api/friends` returns the cached result if it is less than 5 minutes old. Otherwise it fetches from Buckler.
- `?refresh=1` skips the cache.
- The response includes `fetched_at`, so the screen can say "checked 2m ago".
- If a fetch fails and an earlier result exists, even one older than 5 minutes, the endpoint returns that result with an `error` field instead of failing outright.
- The cache lives in the backend process, not in frontend state, because:
  - it survives route changes and remounts of the screen
  - any other screen reusing the data later gets the same rate limit
- Rejected: caching in React Query only. It resets on reload and makes the 5-minute promise depend on the UI.
- Rejected: storing friend data in SQLite. That's persistence the user didn't ask for, and it would need a migration.

### Reuse the sync's Buckler session and client
- The endpoint uses the same saved session as the sync, through the same client construction.
- It surfaces `SessionExpired` the way sync does: "log in" state, and no login window opens by itself.
- It does not run inside the sync loop, so a slow friends request never delays match sync.

### Show Buckler's status name, not a mapped enum
- The UI shows `online_status_name` verbatim and uses `online_status` only for sorting and the dot color: 1 means offline, anything else means online.
- When `battlehub_id` is set, show the Hub region and server number (`battlehub_formated_server_no`).
- When `custom_room_room_id` is set, show "Custom room", plus "passcode" if `custom_room_required_pass_code` is true.
- Rejected: a fixed enum of statuses. Only two values have been observed, so unknown values would render wrong.

### Head-to-head in one grouped query
- `SELECT player2_short_id, player1_result FROM battle WHERE player2_short_id IN (...)`, grouped in Python through `record()`.
- It covers all battle types and the user's full history, LPP6 imports included, matching the monitor's head-to-head.
- Friends the user never played return no record, and the screen shows "No matches".
- A per-battle-type breakdown is returned alongside the total, so the UI can show it in a tooltip.
  - Friend matches are mostly Casual or Custom Room, which other screens filter out by default.

### Sort order
- Online friends first, then by `last_play_at`, newest first.
- Friends with an equal value fall back to name order.

### Response normalization
- Add `summarize_friend()` next to `summarize_play()` in `buckler/normalize.py`.
- Each friend is returned as a flat object:
  - short_id, fighter_id, platform
  - status code, status name, and a location (hub or room detail, or null)
  - last_play_at and friend_since
  - main character id and name, with LP and MR
  - record
- The frontend never sees raw Buckler shapes.

## Risks / Trade-offs

- **[Large friend lists may paginate]**
  - `page` exists, but the page size is unknown: 58 friends fit on one page.
  - → If the response suggests more pages (a full page, or a total field), fetch the next pages up to a cap of 5 pages, all within the same cached load. Confirm with a capture once a list that large is available. Until then, a single page is acceptable.
- **[`last_play_at` is last played, not last online]**
  - → Label it "Last played", never "Last online".
- **[Buckler changes the friend page shape]**
  - → Normalization tolerates missing keys like `summarize_play` does, and a fixture test pins the current shape.
- **[Logged out or offline]**
  - → The screen shows the existing log-in prompt or offline message. Local records are still computable, but without a friend list there is nothing to list, so the screen explains why it is empty.

## Open Questions

- Does Buckler paginate the friend list, and at what size? This doesn't change the approach: the cap above covers it.
