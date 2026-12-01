# Development

```
backend/    Python: FastAPI API, Buckler sync, LPP6 importer, SQLite store
frontend/   React + TypeScript (Vite) UI
openspec/   Specs and change history
packaging/  PyInstaller spec and launcher
scripts/    Build, version-stamping and release-packaging scripts
docs/       Migration, Buckler endpoints, releasing, cutover checklist
```

User data never lives in this repo. The app keeps it in
`%LOCALAPPDATA%\sf6_tracker\`: the match database, backups, the Buckler login
session, settings and logs. Set `SF6_TRACKER_DATA_DIR` to use a different
folder, which you should do while developing.

## Setup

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

## Running

Use a throwaway data folder, so you don't touch your real data:

```powershell
$env:SF6_TRACKER_DATA_DIR = "$PWD\local\appdata"
```

In two terminals:

```powershell
# 1. Backend API on http://127.0.0.1:8765
.venv\Scripts\python -m sf6_tracker serve

# 2. Frontend with hot reload on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm run dev
```

Add `--no-sync` to `serve` to work without Buckler. To run the real desktop
window against a production frontend build:

```powershell
cd frontend; npm run build; cd ..
.venv\Scripts\python -m sf6_tracker
```

Other commands:

```powershell
.venv\Scripts\python -m sf6_tracker import-lpp6 "<path to lpp6>"   # import an LPP6 folder
.venv\Scripts\python -m sf6_tracker capture-buckler                # save raw Buckler responses (gitignored)
.venv\Scripts\python -m sf6_tracker openapi backend\openapi.json   # then: cd frontend; npm run gen:api
```

## Building the desktop app

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

This builds the frontend, runs the backend tests and packages
`dist\sf6_tracker\` (about 150 MB) with PyInstaller. The result runs without
Python or Node installed. Close any running copy first, because Windows locks
the exe.

To publish a release, see [releasing.md](releasing.md).

## App icon

The icon source is `packaging\icon\icon.svg`. After changing it, update the
matching geometry in `scripts\make_icon.py` and regenerate the outputs:

```powershell
.venv\Scripts\python scripts\make_icon.py
```

This writes `packaging\icon\sf6_tracker.ico` (16 to 256 px, used for the exe),
`frontend\public\favicon.png` and `frontend\src\assets\app-icon.svg` (the left
rail). The outputs are committed, so normal builds don't need Pillow.
