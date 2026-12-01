# Proposal

## Why

LPP6, the closed-source Street Fighter 6 tracker the user relies on, is going out of service. Its local store holds ~15 months of match history (7,710 battles since Aug 2025, plus 14 closed-season snapshots) that Buckler's Boot Camp no longer serves, so losing the app means losing the data. LPP6 is also fragile: it hard-codes Buckler's Next.js build ID and failed with hundreds of consecutive 404s whenever Capcom redeployed the site.

This change recreates LPP6's core functionality as an app the user owns and can maintain (Python + React, packaged as a launchable desktop app), with preservation and reuse of the existing data as the top priority. Phase 1 aims for a close recreation; improvements come in later changes.

## What Changes

- New desktop application: a single launchable Windows app (native window, no separate browser or server for the user to manage) replacing `lpp6.exe`.
- One-time-safe, re-runnable import of LPP6 user data (`lpp_<sid>.db` battle history, `act_data.db` closed-season snapshots) into the new app's store, after a frozen, checksummed backup of the LPP6 `user/` folder. The LPP6 folder is never modified.
- Buckler sync: CAPCOM ID login through a visible browser window only when the session is missing or expired; background polling of the user's battle log and profile; automatic discovery of Buckler's current build ID so site redeploys do not break syncing; de-duplicated insertion of new matches by `replay_id`.
- Live monitor screen (LPP6 "Monitor"): current LP/MR and session delta, recent/last-100/matchup win rates, current opponent lookup (profile, LP/MR, play counts, head-to-head record from local history, their per-phase character usage), recent battle history with streaks, and last-100 battle-stat averages (drive/SA gauge usage).
- Battle analytics screen (LPP6 "Analytics"): filterable battle log (my character, opponent character, phase/date, battle type, input type) with set aggregation, search and pagination, plus win-rate breakdown views.
- Point history screen (LPP6 "Points"): LP or MR over time for a character and phase, with min/average/max and match counts by opponent character.
- Season ("Phase") history: phase calendar and per-character league snapshots for closed phases, used as a filter across all screens.

Out of scope for this change (deferred to later phases): OBS overlay and overlay design editor, OBS text-file outputs, Fighters List (friends/follows/club), global Ranking screen, QR code, Japanese localization, automatic app updates.

## Capabilities

### New Capabilities

- `legacy-data-migration`: Backing up LPP6 user data and importing its battle history and closed-season snapshots into the app's store, losslessly and idempotently, with verification against the source.
- `buckler-sync`: Authenticating to Buckler via an interactive CAPCOM ID browser login, resolving the current site build ID, polling the user's battle log and profile, and persisting new matches without duplicates.
- `live-monitor`: The real-time session dashboard: current LP/MR and deltas, session and recent win rates, current-opponent lookup and head-to-head record, recent battle history and streaks, and recent battle-stat averages.
- `battle-analytics`: Filtering and browsing the full local battle history and computing win-rate breakdowns (by opponent character, league, trend, time) over any filter.
- `point-history`: Charting LP or MR progression over time for a selected character and phase, with summary statistics.
- `season-history`: The phase calendar and closed-phase character league snapshots, and phase-based filtering used by the other screens.
- `desktop-shell`: Launching the app as a single desktop program, its navigation shell, status reporting, and persistence of user preferences between runs.

### Modified Capabilities

None. This is a new project with no existing specs.

## Impact

- New codebase in this repository: Python backend (local API, sync, importer, SQLite store), React frontend, desktop packaging.
- New dependencies: FastAPI/uvicorn, httpx, pywebview, PyInstaller; React, a charting library, a data-grid/table library.
- External system: Buckler's Boot Camp (`streetfighter.com/6/buckler`), an undocumented, unversioned site that can change without notice. Polling stays at LPP6's modest rate (one cycle every ~45 s) to avoid burdening the site.
- User data: reads from `C:\Users\frogg\OneDrive\Desktop\lpp6\user` (read-only); writes only to the new app's data directory. Login session data stays local and is never stored in the repository.
