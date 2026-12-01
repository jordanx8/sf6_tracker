# PyInstaller spec: one-folder build of the SF6 Tracker desktop app.
# Build with scripts\build.ps1 (builds the frontend first).
import os

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

ROOT = os.path.abspath(os.path.join(SPECPATH, ".."))
FRONTEND_DIST = os.path.join(ROOT, "frontend", "dist")
if not os.path.isfile(os.path.join(FRONTEND_DIST, "index.html")):
    raise SystemExit("frontend/dist is missing - run `npm run build` in frontend/ first (scripts/build.ps1 does this).")

datas = [(FRONTEND_DIST, "frontend")]
datas += collect_data_files("sf6_tracker")  # migrations/*.sql, refdata/*.json

hiddenimports = collect_submodules("sf6_tracker") + collect_submodules("uvicorn")

a = Analysis(
    [os.path.join(SPECPATH, "launcher.py")],
    pathex=[os.path.join(ROOT, "backend")],
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "pytest", "matplotlib", "numpy", "pandas"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="sf6_tracker",
    console=False,  # no console window
    disable_windowed_traceback=False,
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="sf6_tracker", upx=False)
