# Buckler endpoints

Buckler's Boot Camp (`https://www.streetfighter.com/6/buckler`) is an
undocumented Next.js site. Everything below was **confirmed against live
responses on 2026-12-01** (`sf6_tracker capture-buckler`). Scrubbed copies of
those responses are kept in `backend/tests/fixtures/buckler/` as regression tests.

## Build id

Page data lives at `/6/buckler/_next/data/<buildId>/en/<page>.json`. The
`buildId` changes on every Buckler deploy. SF6 Tracker reads it from the
`__NEXT_DATA__` script on an HTML page (`/6/buckler/en/profile/<sid>`) and
re-reads it once whenever a data URL returns 404. LPP6 hard-coded it, and its
log shows 821 consecutive 404s after one redeploy.

## Endpoints

| Purpose | Request | Notes |
|---|---|---|
| Profile | `GET _next/data/<id>/en/profile/<sid>/play.json?sid=<sid>` | `pageProps.fighter_banner_info`, `pageProps.play.{battle_stats, character_league_infos, current_season_id}`, `pageProps.common.loginUser` |
| Battle log | `GET _next/data/<id>/en/profile/<sid>/battlelog/{rank,casual,hub,custom}.json?sid=<sid>&page=<n>` | `replay_list[]` (10 per page), `current_page`, `total_page` (max 10 pages). **The plain `battlelog.json` is the Ranked log, not all types.** Each type must be fetched separately. |
| Phase data | `POST api/profile/play/act/<kind>` with a JSON body; the result is under `response` | `leagueinfo` and `highest/master_rating_info`: `{targetShortId, targetSeasonId, locale, peak}` → `character_league_infos[].league_info`. `characterwinrate`: `{targetShortId, targetSeasonId, targetModeId, lang}` → `character_win_rates[]`. `targetModeId` 1 = all modes (what LPP6 showed), 2 = Ranked. |
| MR ranking | `GET _next/data/<id>/en/ranking/master.json?…` | Required base parameters: `character_filter=1&character_id=luke&platform=1&user_status=1&home_filter=1&home_category_id=0&home_id=0&league_rank=0&page=1&season_type=1`. Per character: `character_filter=4&character_id=<tool name, e.g. gouki>`. Per country: `home_filter=3&home_category_id=7&home_id=<home id>`. Your position: `master_rating_ranking.my_ranking_info.order` (0 = not ranked there) out of `total_count`. |

| Mutual friends | `GET _next/data/<id>/en/fighterslist/friend.json` | Confirmed 2026-12-09. `pageProps.friend_list[]` (58 friends came on one page; `page` is present, page size unknown). Each entry: `registered_at` (friends since) and a full `fighter_banner_info` like the profile's: `personal_info.{short_id, fighter_id, platform_name}`, `last_play_at` (last *played*, not last online), `favorite_character_{id,name}` + `favorite_character_league_info.{league_point, master_rating}`, `friendship` (3 = mutual), and `online_status_info` (below). Fetched only when the Friends screen opens, at most every 5 minutes. |

`online_status_info.online_status` is 1 for "Offline"; any other value is online.
The display text is `online_status_data.online_status_name` - seen so far:
"Offline" (1) and "Menu" (2), so the app shows that text as-is rather than
mapping codes. A friend in a Battle Hub has `battlehub_id`,
`battlehub_region_name` and `battlehub_formated_server_no` set; one in a custom
room has `custom_room_room_id` and `custom_room_required_pass_code`. (Hub and
room states were not seen live yet; the test fixture fakes them from the field
names.)

The overall MR rank ("All") comes from the profile:
`fighter_banner_info.favorite_character_league_info.master_rating_ranking`.

## Sync request budget

| When | Requests |
|---|---|
| Every cycle (45 s by default) | Ranked log page 1, plus one of Casual / Hub / Custom in rotation |
| First cycle after start | Page 1+ of all four logs (backfill until known matches) |
| Only when new matches arrive | Your profile, 2 ranking pages, the latest opponent's profile, and 3 phase-data calls × 2 phases |

## Battle-log replay → stored battle

`replay_list[]` items have `replay_id`, `uploaded_at`, `replay_battle_type`,
`replay_battle_sub_type`, `battle_version`, and `player1_info` / `player2_info`.
Those hold `home_id`, `character_id`, `battle_input_type`, `league_point`,
`league_rank`, `master_league`, `master_rating`, `master_rating_ranking`,
`round_results`, and `player.{fighter_id, short_id}`.

They are converted to LPP6's 33-column layout, and the live replays matched
LPP6's stored rows field for field (20 of 20 overlapping matches):

- `player1_*` is always the user. When the user was on side 2, the sides are swapped and `player1_side_id` = 2.
- `round_win_count` is the number of non-zero entries in `round_results`. The value is the round finish type: 0 = round lost.
- `result` compares round wins: 1 win, 2 lose, 0 draw (for example `[5, 0, 4]` vs `[0, 5, 4]`).

## Login and session expiry

Login happens in an ordinary WebView2 window (`sf6_tracker login`). After the
CAPCOM ID step, Buckler shows **"select platform"** (`/auth/select-platform`).
Its home page does not name the logged-in user (`loginUser` is just `{flg}`),
so the login window confirms the login by requesting the user's `play.json`
from inside the window and reading `common.loginUser.shortId`. Cookies that
matter: `buckler_id`, `buckler_r_id` (plus analytics cookies).

A session counts as expired when a request is redirected to `/auth/...`,
returns 401 or 403, or returns `pageProps.__N_REDIRECT` pointing at the login
page.
