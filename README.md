# SF6 Tracker

A Street Fighter 6 match tracker for Windows that replaces LPP6. It imports your
LPP6 history and keeps syncing new matches from Buckler's Boot Camp.

## Screens

All four screens use the Midnight night theme. Each screen's filters are the
chips under its title.

- **Session:** tonight at a glance. Shows your current LP/MR and the change
  this session (with a trend line), your sets, a momentum read ("On a roll",
  "Tilting"), the current matchup, and a scouting card for the opponent you
  just played: your record against them and their mains. Everything from
  LPP6's Monitor (last 100, ranking, averages, gauge usage) is further down.
- **Matchups:** a heat grid of your characters against theirs. Click a cell
  for that matchup's record, sets and latest games. The full battle log
  (individual matches, sets, or by opponent) and the win-rate breakdowns are
  below it.
- **Rank journey:** LP or MR over time, drawn on league bands, with your best
  and low points marked and win streaks shaded.
- **Calendar:** each phase's days played, colored by win rate, plus when in
  the day you play, phase totals, and the end-of-phase league results.

```
backend/    Python: FastAPI API, Buckler sync, LPP6 importer, SQLite store
frontend/   React + TypeScript (Vite) UI
openspec/   Specs and change proposals
scripts/    Build scripts
docs/       Migration, Buckler endpoints, cutover checklist
```

Your data never lives in this repo. It is kept in `%LOCALAPPDATA%\sf6_tracker\`
(the match database, backups, the Buckler login session, settings and logs).
Set `SF6_TRACKER_DATA_DIR` to use a different folder, for example a scratch
folder while developing.

## Development setup

Requirements: Python 3.12+ and Node 20+.

```powershell
# Backend
python -m venv .venv
.venv\Scripts\python -m pip install -e "backend[dev]" --config-settings editable_mode=compat
.venv\Scripts\python -m pytest backend

# Frontend
cd frontend
npm install
npm test
```

## Running in development

In two terminals:

```powershell
# 1. Backend API on http://127.0.0.1:8765
.venv\Scripts\python -m sf6_tracker serve

# 2. Frontend with hot reload on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm run dev
```

To run the real desktop window against a production frontend build:

```powershell
cd frontend; npm run build; cd ..
.venv\Scripts\python -m sf6_tracker
```

Use a throwaway data folder while developing, so you don't touch your real data:

```powershell
$env:SF6_TRACKER_DATA_DIR = "$PWD\local\appdata"
```

## Importing LPP6 data

See [docs/migration.md](docs/migration.md).

## Building and installing

Build the desktop app (frontend, then tests, then a PyInstaller one-folder package):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

The result is `dist\sf6_tracker\` (about 150 MB). It contains `sf6_tracker.exe`
plus its runtime. Python and Node are **not** needed on the machine that runs it.

**Install:** copy the `dist\sf6_tracker` folder anywhere, for example
`%LOCALAPPDATA%\Programs\SF6 Tracker`, and pin `sf6_tracker.exe` to Start or the
taskbar. Only one copy runs at a time. Launching it again brings the open window
to the front.

**First launch:** the app offers to import your LPP6 folder. Use the log-in
button to sign in to Buckler in a browser window, which closes by itself once
you're logged in. The login window is an ordinary Edge (WebView2) window, so
you complete any Capcom or Cloudflare verification there yourself.

**Update:** close the app, then replace the program folder with a newer build.
Your data is not in the program folder. It lives in
`%LOCALAPPDATA%\sf6_tracker\`, so updating or reinstalling never touches it.

**Uninstall:** delete the program folder. To also delete your data, delete
`%LOCALAPPDATA%\sf6_tracker\`. Back it up first if you want to keep your match history.

**Requirements:** Windows 10/11 with the Microsoft Edge WebView2 Runtime
(included with Windows 11). If it's missing, the app says so and links to
Microsoft's download page.
