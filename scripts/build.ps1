# Build the SF6 Tracker desktop app into dist\sf6_tracker\sf6_tracker.exe
#
#   powershell -ExecutionPolicy Bypass -File scripts\build.ps1
#
# Requires the dev environment from README.md (.venv with backend[dev], Node).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host '==> Building frontend'
Push-Location frontend
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'frontend build failed' }
Pop-Location

Write-Host '==> Running backend tests'
& .venv\Scripts\python -m pytest -q backend
if ($LASTEXITCODE -ne 0) { throw 'backend tests failed' }

Write-Host '==> Packaging with PyInstaller'
& .venv\Scripts\python -m PyInstaller --noconfirm --clean --distpath dist --workpath build packaging\sf6_tracker.spec
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller failed' }

# .NET config next to the exe: lets pythonnet load its DLLs even when the files carry
# Windows' "downloaded from the internet" mark (see packaging\sf6_tracker.exe.config).
Copy-Item packaging\sf6_tracker.exe.config dist\sf6_tracker\sf6_tracker.exe.config -Force

Write-Host ''
Write-Host "Done: $root\dist\sf6_tracker\sf6_tracker.exe"
