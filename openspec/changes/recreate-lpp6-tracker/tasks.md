# Tasks

## 1. Project scaffolding

- [x] 1.1 Initialize a git repo with a `.gitignore` that excludes user data, `%LOCALAPPDATA%` exports, `*.db`, `browser-profile/`, build output, and `node_modules`; verify `git status` shows no data files after copying a sample DB into the tree
- [x] 1.2 Create the Python backend package (`backend/`, managed with `uv` or `pip` + `pyproject.toml`) with FastAPI, uvicorn, httpx, pydantic, playwright, pywebview and pytest; verify `pytest` runs (zero tests) and `python -m sf6_tracker --help` prints usage
- [x] 1.3 Create the React + TypeScript frontend (`frontend/`, Vite) with MUI, Recharts, TanStack Query and React Router; verify `npm run build` produces static files and `npm run dev` serves a placeholder page
- [x] 1.4 Implement the data-directory resolver (`%LOCALAPPDATA%\sf6_tracker\` with `backups/`, `logs/`, `browser-profile/`, `settings.json`) and allow overriding it with an env var for tests; verify with a unit test that the directories are created under a temp override
- [x] 1.5 Write a `README.md` covering the dev setup (backend, frontend, running both); verify by following it from a clean checkout

## 2. Local store

- [x] 2.1 Implement SQLite connection management and a numbered migration runner with a `schema_version` table; verify with tests that migrations apply once and are no-ops on rerun
- [x] 2.2 Create the initial schema: `battle` (all 33 LPP6 columns plus `replay_id UNIQUE`, `source`, `ingested_at`, and indexes), `season_snapshot`, `phase`, `character` and `profile_cache`; verify by test that inserting a duplicate `replay_id` is rejected
- [x] 2.3 Seed `phase` from LPP6's `act.json` and `character` from `character.json` (vendored as reference data, not user data); verify by test that phases 0-14 resolve and that a timestamp maps to the right phase
- [x] 2.4 Define enums and constants for the battle-type, result, input-type and placeholder-point codes documented in design.md; verify with unit tests on the decoding helpers

## 3. LPP6 backup and import (highest priority)

- [x] 3.1 Build synthetic LPP6-shaped fixture databases (`battle`, `closed_act_data`) for tests, including a draw, placeholder LP -1, Modern input, and every battle type; verify the fixtures load and match the real schemas exactly
- [x] 3.2 Implement the backup step: copy the LPP6 `user/` folder into `backups/lpp6-<timestamp>/` and write `MANIFEST.json` with SHA-256 hashes; verify with tests that the manifest hashes match and that a failed copy aborts with no import
- [x] 3.3 Implement source validation (the folder contains `lpp_<sid>.db` with a `battle` table) and detect the default `Desktop\lpp6` path; verify with tests for valid, missing and wrong-shape folders
- [x] 3.4 Implement the battle import as one transaction, reading the backup copy read-only, with `ON CONFLICT(replay_id) DO NOTHING` and `source='lpp6'`; verify by test that a second run inserts 0 rows and that pre-existing synced rows are untouched
- [x] 3.5 Implement the season snapshot import (upsert by season, type and mode); verify by test that all fixture snapshots import and that a rerun creates no duplicates
- [x] 3.6 Implement post-import verification (per-row equality on the 33 original columns, plus count, W/L/D and date-range checks) with rollback on mismatch; verify with a test that corrupts one row mid-import and asserts a full rollback
- [x] 3.7 Add a test that hashes the source folder before and after an import and asserts nothing changed
- [x] 3.8 Add the CLI command `sf6_tracker import-lpp6 <path>` that prints the verification summary; verify by running it against a temp copy of the real LPP6 folder and confirming it reports 7,710 battles, 14 snapshots, W/L/D totals of 4089/3620/1 and a date range of 2025-08-12 to the latest match (do not commit real data)
- [x] 3.9 Document the import, backup layout and recovery steps in `docs/migration.md`; verify that the documented command runs as written

## 4. Backend API and statistics

- [x] 4.1 Create the FastAPI app skeleton serving the built frontend and `/api` routes, bound to `127.0.0.1` on an ephemeral port; verify with a TestClient test of `/api/health`
- [x] 4.2 Implement the shared filter model (my character, opponent characters, phase or date range, battle type, input type) and its SQL translation; verify with tests covering each filter alone and in combination
- [x] 4.3 Implement the battle-log endpoint with pagination, opponent-name search and the three aggregation modes (individual, consecutive sets, by opponent); verify with tests, including the 3-match set example from the spec and a draw
- [x] 4.4 Implement win-rate breakdown endpoints (by opponent character, by league, daily trend, hour of day, detailed matchup grid), using local time for the hour buckets; verify each with fixture-based tests
- [x] 4.5 Implement the point-history endpoint (series excluding placeholders, plus current, delta, min/avg/max with timestamps and count by opponent character); verify with tests including the placement-period scenario
- [x] 4.6 Implement the monitor endpoints (session stats from a start time, last-100 by character, current-phase matchup, head-to-head vs an opponent, recent battles with max streaks, latest opponent profile, MR ranking, battle-stat averages); verify with tests that check streak and head-to-head math against hand-computed fixtures
- [x] 4.7 Implement the season endpoints (phase list with current default, snapshot by phase, local per-character phase totals); verify with tests
- [x] 4.8 Implement settings persistence endpoints (window state, LP/MR toggle, opponent-name visibility, sync interval, per-screen filters); verify that a round-trip test survives a restart
- [x] 4.9 Add the Server-Sent Events stream for sync status and data-changed events; verify with a test that an emitted event reaches a subscribed client
- [x] 4.10 Generate TypeScript API types from the OpenAPI schema into `frontend/src/api/`; verify that `npm run typecheck` passes against the generated types

## 5. Buckler sync

- [x] 5.1 Spike: capture real Buckler responses (play.json, the battle log per battle type, ranking, the act API) while logged in, scrub fighter names and IDs, and save them as test fixtures; record which `/api/...` endpoints can replace `_next/data` in `docs/buckler-endpoints.md`
- [x] 5.2 Implement Pydantic models for the captured payloads, keeping the raw JSON for unknown fields; verify with fixture parsing tests, including one with an added unknown field
- [x] 5.3 Implement build-ID resolution from `__NEXT_DATA__`, with re-resolve-and-retry-once on 404; verify with a mocked-HTTP test where the first ID 404s and the retry succeeds
- [x] 5.4 Implement the Playwright login flow (persistent context in `browser-profile/`, headed window, success detection, cookie handoff to httpx, early-close handling) plus first-use Chromium install with progress; verify manually by logging in and confirming no password appears in the data dir (record the result in the PR)
- [x] 5.5 Implement session-expiry detection (login redirect, 401/403, missing loginUser) that pauses sync and raises a "login required" state without opening a window; verify with mocked responses
- [x] 5.6 Implement the sync worker (configurable interval ≥30 s, manual trigger, paging until known replay IDs, all battle types, inserts with `source='buckler'`, profile and opponent refresh on new matches, backoff to 5 min); verify with mocked-HTTP tests covering new match, duplicate, gap backfill and backoff
- [x] 5.7 Implement phase-rollover detection that stores a closed-phase snapshot and adds new phases; verify with a test that simulates crossing a phase end time
- [x] 5.8 Add rotating log files that redact cookies and tokens; verify with a test that a logged request contains no cookie value

## 6. Frontend: shell and screens

- [x] 6.1 Build the app shell (dark MUI theme, left icon rail, collapsible side panel, status bar fed by SSE, login prompt and logged-in indicator, refresh button); verify by checking navigation between all four screens in the dev server
- [x] 6.2 Build the first-run import flow (detected-path prefill, folder picker, progress, verification summary, error states); verify against a temp copy of the LPP6 folder
- [x] 6.3 Build the Monitor screen (current LP/MR with delta and toggle, four win-rate gauges, opponent panel with play-count bar, head-to-head record, phase character-usage tables, recent battle history with streaks, MR ranking, last-100 averages, drive/SA gauge breakdowns, opponent-name toggle, session start control) with live SSE refresh; verify visually against LPP6's Monitor screenshot using imported data
- [x] 6.4 Build the Analytics screen (filter panel, header with total and win rate, tabs for Battle Log, Win Rate, League, Win Rate Trend, Time and Detailed, aggregation selector, search, pagination, opponent drill-down, persisted filters); verify that Phase 13 Rank Match totals match LPP6's displayed figures (707 battles, 50.07%)
- [x] 6.5 Build the Points screen (character, phase and point-type selectors, area chart with tooltips, current/delta/min/avg/max with dates, Count by character tab, empty state); verify that the ARJUN Phase 13 LP chart no longer drops to -1
- [x] 6.6 Build the Season History screen (phase list, per-character snapshot table, local phase totals); verify that every imported phase 0-13 renders
- [x] 6.7 Add component tests (Vitest + Testing Library) for the filter panel, aggregation selector and opponent-name masking; verify they pass with `npm test`

## 7. Desktop packaging

- [x] 7.1 Implement the pywebview launcher (start the backend thread, wait for health, open the window at the saved size and position, shut down cleanly on close); verify that closing the window leaves no `sf6_tracker` processes running
- [x] 7.2 Add a single-instance lock that focuses the existing window on a second launch; verify manually by launching twice
- [x] 7.3 Add a WebView2 runtime check with a friendly message and download link; verify by simulating its absence
- [x] 7.4 Create the PyInstaller one-folder spec that bundles the built frontend with no console window, plus a build script (`scripts/build.ps1`) that builds frontend then backend; verify that the produced `sf6_tracker.exe` launches on a machine without Python or Node
- [x] 7.5 Document building, installing and updating the app (data lives in `%LOCALAPPDATA%`, so replacing the program folder is safe) in the README; verify by replacing a build and confirming data persists

## 8. Integration and cutover verification

- [ ] 8.1 End to end: run the packaged app on a fresh data dir, import the LPP6 folder, log in, play or wait for a match, and confirm it syncs with no duplicate of the LPP6 rows
- [ ] 8.2 Side-by-side check with LPP6: compare the Monitor current LP/MR, Analytics totals for two filter combinations, and one Points chart; record the results in `docs/cutover-checklist.md`
- [x] 8.3 Offline check: launch with networking disabled and confirm all screens render from local data and the status shows offline

## Workflow follow-up

- Archive the change after the cutover checklist passes and LPP6 is retired.
- Future changes (Phase 2): OBS overlay and design editor, OBS text outputs, Fighters List, Ranking screen, improvements beyond LPP6.
