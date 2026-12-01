# Design

## Context

See proposal.md for motivation. Facts established by inspecting the LPP6 install (`C:\Users\frogg\OneDrive\Desktop\lpp6`) that shape this design:

- **LPP6 stack**: PyInstaller-packed Python (`lpp6.exe`) using Selenium + a bundled Chrome profile for login, `requests` for fetching, Eel for a web-based desktop GUI, and tkinter dialogs. The overlay is a React build whose source maps still contain the original component source. They are a reference for the deferred overlay work.
- **Data sources on Buckler** (as LPP6 used them):
  - `/6/buckler/_next/data/<buildId>/en/profile/<sid>/play.json` gives profile, league info per character, battle stats, and win rates by rival character
  - `/6/buckler/_next/data/<buildId>/en/profile/<sid>/battlelog/rank.json` (and other battle-type logs) gives recent matches
  - `/6/buckler/_next/data/<buildId>/en/ranking/master.json` gives MR ranking
  - `/6/buckler/api/profile/play/act/...` (e.g. `leagueinfo`, `characterwinrate`, `highest/master_rating_info`) gives per-phase data
- **Failure mode**: `<buildId>` changes on every Buckler deploy. LPP6's log shows 821 consecutive 404s against a stale build ID.
- **LPP6 battle store** (`user/lpp_<sid>.db`, table `battle`): 33 columns copied 1:1 from Buckler's battle log, normalized so `player1_*` is always the user. 7,710 rows, all `replay_id`s unique and non-empty, `uploaded_at` is unix seconds, and `player*_round_results` is a JSON array stored as text (values are round finish types). Codes confirmed from LPP6's language file and data:
  - `battle_type`: 1 Rank, 2 Casual, 3 Battle Hub, 4 Custom Room
  - `player1_result`: 1 win, 2 lose, 0 draw
  - `battle_input_type`: 0 Classic, 1 Modern
  - `league_point` = -1 means not ranked/placement (145 rows)
- **LPP6 season store** (`user/act_data.db`, table `closed_act_data`): one JSON document per `(season_id, type_id, mode_id)` holding `character_league_infos` for each closed phase (14 rows).
- **Phase calendar**: `config/act.json` maps phase id to `[start_unix, end_unix]`. Phases 0-14 run from Jun 2023 through Jan 2027.
- **LPP6 UI** (from screenshots): a left icon rail with these screens: Monitor, Analytics, Points, Fighters List, Ranking, Overlay design. It uses a dark theme with dense data tables and a status line at the bottom ("Finish fetch").
- LPP6 is still running and writing to its store as of 2026-12-01, so both apps can run side by side for verification.

## Goals / Non-Goals

**Goals:**
- Zero loss of LPP6 history. The new store becomes a strict superset of the LPP6 store.
- A layout and workflow close to LPP6 for the in-scope screens, so the user can switch without relearning.
- Sync that survives Buckler redeploys without code changes.
- A codebase the user can maintain in Python and React.

**Non-Goals:**
- Pixel-perfect visual parity with LPP6.
- Multiple user accounts in one install. A single CAPCOM ID per install, matching LPP6's `lpp_<sid>.db` model.
- Backfilling matches older than what LPP6 recorded or Buckler still serves.
- Cross-platform packaging. Windows only for this phase.

## Decisions

### D1. Process architecture: FastAPI backend inside a pywebview desktop window
One Python process starts a FastAPI server on `127.0.0.1` with an ephemeral port and a background sync worker, then opens a pywebview window pointed at it. pywebview uses the system WebView2 (Edge), so no browser is bundled. The React app is built to static files and served by the same FastAPI app.
- *Alternatives*: Eel (what LPP6 used, now lightly maintained); Electron/Tauri (adds a Node or Rust toolchain on top of Python); a plain browser tab (the user wants a launchable desktop app).
- Serving over HTTP, rather than through a pywebview JS bridge, keeps the React app a normal SPA that can later also back the OBS overlay as a browser source.

### D2. Packaging: PyInstaller one-folder build with a single launcher exe
The output is a folder with `sf6_tracker.exe`, the Python runtime and the built frontend. No browser is bundled. Both the app window and the login window use the system WebView2 runtime. One-folder is chosen over one-file for faster startup and fewer antivirus false positives.

### D3. Storage: SQLite in a per-user data directory, schema-compatible with LPP6
- The data directory is `%LOCALAPPDATA%\sf6_tracker\` and holds `tracker.db`, `browser-profile\`, `backups\`, `logs\` and `settings.json`. User data never lives in the install folder or the repo.
- The `battle` table keeps every LPP6 column name and meaning unchanged. It adds `replay_id` as `UNIQUE`, plus `source` (`lpp6` | `buckler`) and `ingested_at`, and indexes on `uploaded_at`, `player1_character_id`, `player2_character_id` and `player2_short_id`.
- `season_snapshot` stores closed-phase documents keyed by `(season_id, type_id, mode_id)` as JSON, mirroring `closed_act_data`.
- `phase` holds the phase calendar, seeded from LPP6's `act.json` and extended from Buckler when new phases appear.
- `character` is seeded from LPP6's `character.json` and refreshed from Buckler data.
- `profile_cache` holds the last fetched profile JSON for the user and recent opponents, with fetch timestamps.
- Schema migrations are numbered SQL scripts tracked in a `schema_version` table.
- *Rationale*: keeping LPP6's column layout makes the import a near-verbatim copy and makes verification trivial. All analytics are SQL aggregates over at most tens of thousands of rows, so no external analytics engine is needed.

### D4. Legacy import: backup, then copy in one transaction, then verify
1. Copy the LPP6 `user/` folder (excluding nothing) to `backups\lpp6-<timestamp>\` and write a `MANIFEST.json` with SHA-256 for each file.
2. Open the source databases read-only (`mode=ro` URI) from the backup copy, not the live LPP6 folder, so a running LPP6 cannot change data mid-import.
3. Run `INSERT ... ON CONFLICT(replay_id) DO NOTHING` for battles and an upsert for season snapshots, all in one transaction.
4. Verify: every source `replay_id` is present, with per-row equality on all 33 original columns. Also compare aggregate checks (total count, wins, losses, draws, min/max `uploaded_at`). Any mismatch rolls back the transaction and reports the failure.
- Re-running is safe, and a later re-import picks up matches LPP6 recorded in the meantime.
- The importer is reachable both from a first-run screen in the app and as a CLI command (`sf6_tracker import-lpp6 <path>`) for scripting and testing.

### D5. Buckler login: an ordinary embedded browser window, shown only when needed
- To log in, the app opens a separate window holding a normal WebView2 (embedded Edge) browser, the same engine as the app window. It loads Buckler's login entry point. The user completes the CAPCOM ID login themselves, including 2FA and any verification Capcom or Cloudflare shows. The app detects success when a Buckler page reports a logged-in user, then reads that window's streetfighter.com cookies (WebView2 cookie manager) and the browser's user agent into `browser-profile/session.json`, and closes the window.
- The window runs in a child process (`sf6_tracker login`), because a pywebview window must own its process's main thread. Its WebView2 profile lives in `browser-profile/webview/`, so Capcom's "remember me" can shorten later logins.
- The app never reads, stores or autofills credentials. It does not import LPP6's `session.pkl` or Chrome profile.
- An expired session is detected when a request is redirected to the login page, returns 401/403, or returns page data with no logged-in user. On expiry the worker pauses, the UI shows a "Log in to Buckler" prompt, and the login window opens when the user clicks it (it does not pop up unprompted mid-match).
- *Revised during implementation:* the first version drove Edge with Playwright. Cloudflare's check on auth.cid.capcom.com recognizes automation-controlled browsers and looped forever. Hiding automation signals would mean evading bot detection, so we use an ordinary, non-automated browser instead.
- *Alternative*: headless login with stored credentials. Rejected because it is fragile against CAPCOM's bot protection and stores the password.

### D6. Build ID resolution and fetch strategy
- To resolve the build ID, the app fetches any Buckler HTML page (the user's profile), parses `__NEXT_DATA__`, reads `buildId` and caches it in memory.
- On a 404 from any `_next/data` URL, it re-resolves once and retries. If the retry also fails, it reports a sync error and backs off.
- Where an equivalent `/6/buckler/api/...` endpoint exists, the app prefers it because those URLs are not build-ID dependent. `_next/data` is the fallback.
- All Buckler response parsing goes through typed models (Pydantic). Unknown fields are kept in raw JSON so schema drift degrades gracefully instead of crashing.

### D7. Sync loop
- One sync cycle runs every 45 s while the app is open: fetch the battle log(s), then insert new `replay_id`s. If there are new matches, it also refreshes the user's profile/LP/MR and fetches the newest opponent's profile.
- The user can trigger a cycle manually, and the interval is configurable (minimum 30 s).
- Exponential backoff on errors, capped at 5 min.
- Pages are fetched until a page contains only known `replay_id`s, so a gap between runs is backfilled as far as Buckler still serves.
- Sync status (last success, current error, next run) is published to the UI over Server-Sent Events. The UI also uses SSE to refresh the Monitor without polling the backend.

### D8. Frontend: React + TypeScript (Vite) with MUI and a charting library
- MUI provides the data grid, selects, tabs and dark theme. It is close to LPP6's look, which appears to be Material-based.
- The charting library is Recharts, used for LP/MR area charts, win-rate gauges and bar charts.
- TanStack Query handles API caching, and React Router handles the Monitor, Analytics, Points and Seasons screens.
- The navigation is a left icon rail plus a screen-specific side panel, the same layout as LPP6.
- *Note*: the backend is Python and the UI is TypeScript (typed React), as discussed. API types are generated from FastAPI's OpenAPI schema so the two sides stay in sync.

### D9. Derived statistics computed server-side
All aggregates (win rates, streaks, set aggregation, LP/MR min/max/avg, per-character breakdowns, last-N averages) are computed in Python/SQL behind API endpoints that take one shared filter object (my character, opponent characters, phase or date range, battle type, input type). This keeps the definitions in one place and testable against LPP6's numbers. Definitions:
- **Set aggregation** ("aggregate consecutive matches"): consecutive battles against the same opponent `short_id`, with no other opponent in between, form one set. The set result is win/lose/draw by majority of battle results.
- **Streaks**: the longest consecutive run of wins or losses in the filtered, time-ordered battles. Draws break a streak.
- **LP/MR values**: `-1` and `0` placeholder values (unranked or placement) are excluded from min/avg/max and shown as gaps in charts. (LPP6 plotted them as real values, as its ARJUN chart shows.)

## Risks / Trade-offs

- [Buckler changes its URLs or payload shape] → Typed parsing with raw-JSON fallback, build-ID auto-resolution, a clear sync-error state, and fixture-based tests from captured responses, so a fix is a small parser change.
- [CAPCOM blocks automated access or adds stricter bot detection] → Login is done by the human in a real browser. Polling stays at LPP6's rate. If fetching becomes impossible, the app still works fully offline on local data (LPP6 had an offline mode too).
- [Import mismatch or partial import] → Single transaction, row-level verification, a frozen backup with checksums, and the LPP6 folder never touched. The user can re-run the import at any time.
- [Running LPP6 and the new app together doubles Buckler polling] → Acceptable during the short verification window. The README recommends closing LPP6 once totals match.
- [WebView2 runtime missing on the machine] → It ships with Windows 11. The app detects its absence and shows the Microsoft download link.
- [Overlay deferred] → The React/HTTP architecture (D1) keeps adding it later cheap. LPP6's overlay source maps and `overlay_data.json` contract are preserved in the backup for reference.

## Migration Plan

1. Install and launch the new app. The first-run screen asks for the LPP6 folder (defaulting to `Desktop\lpp6`), backs it up and imports it.
2. The app shows the import verification summary (counts, date range, win/loss totals). The user spot-checks totals against LPP6.
3. Log in to Buckler. Sync starts and fills the gap since LPP6's last write.
4. Run both apps for a few sessions. Compare the Monitor and Analytics numbers.
5. Retire LPP6. Keep the backup folder indefinitely.

Rollback: the LPP6 install and its data are never modified, so the user can keep using LPP6 at any point. Deleting `%LOCALAPPDATA%\sf6_tracker\` fully removes the new app's state.

## Open Questions

- Exact `/api/...` endpoint coverage for battle logs. Whether battle logs can be fetched without `_next/data` determines how much of D6's fallback path is exercised. This is settled by a spike during implementation and does not change the specs.
- Whether LPP6's "Win Rate by Master Rating", "League" and "Time" analytics views bucket data in a way worth matching exactly, or whether reasonable buckets are fine. This can be tuned once the views exist.
