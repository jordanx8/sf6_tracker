# Releasing SF6 Tracker

Releases are built by GitHub Actions when you push a version tag. When the app
starts, it checks GitHub once for a newer release and shows a notice if there
is one. It never downloads or installs anything itself.

## One-time setup

**Make the repository public.** On GitHub, open
`jordanx8/sf6_tracker` → Settings → General → Danger Zone → Change visibility →
Public. While the repo is private, GitHub answers the app's check with 404 and
Settings shows "Couldn't check for updates: No public release found".

Before you make it public, check that nothing private is committed. User data,
login sessions, real Buckler captures and screenshots are all excluded by
`.gitignore`.

## Cutting a release

1. Bump nothing by hand. The version comes from the tag.
2. Rename `## [Unreleased]` in `CHANGELOG.md` to `## [X.Y.Z] - date` (or add
   that section), written for players. It
   becomes the release notes, which the app shows under "What's new". The
   release fails if the section is missing.
3. Make sure `master` builds and its tests pass locally:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\build.ps1
   ```
4. Tag and push:
   ```powershell
   git tag v0.2.0
   git push origin master
   git push origin v0.2.0
   ```

Tags must look like `vMAJOR.MINOR.PATCH` (`v0.2.0`, `v1.4.12`). Anything else
doesn't trigger a release.

## What the workflow does

`.github/workflows/release.yml` runs on `windows-latest`:

1. `scripts/set_version.py <tag>` stamps the version into
   `backend/sf6_tracker/__init__.py`, the single version source.
2. Installs the backend into a fresh `.venv`.
3. `scripts/build.ps1` builds the frontend, **runs the backend tests** and packages
   the app with PyInstaller. Failing tests stop the release.
4. `scripts/package_release.py <tag>` writes `release/sf6_tracker-<tag>-win64.zip`
   (extracts to `sf6_tracker\…`) and `release/SHA256SUMS.txt`.
5. `scripts/release_notes.py <tag>` takes the tag's section of `CHANGELOG.md`
   as `release/NOTES.md`.
6. Publishes a GitHub Release for the tag with both files and those notes. Edit
   the notes on GitHub afterwards if you like; the app shows whatever the release
   body says.

To try steps 1, 3 and 4 locally, run them in order. They write `dist/` and
`release/`, which are ignored by git:

```powershell
.venv\Scripts\python scripts\set_version.py v0.2.0
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
.venv\Scripts\python scripts\package_release.py v0.2.0
```

## How users update

1. At launch, a banner says "SF6 Tracker v0.3.0 is available (you have v0.2.0)".
2. **What's new** shows the release notes. **Download** opens the release page in
   the browser. **Skip this version** hides that version for good; newer ones are
   still announced. **×** hides the banner until the next launch.
3. Close SF6 Tracker, download the zip, and replace the program folder with the
   extracted `sf6_tracker` folder. Data in `%LOCALAPPDATA%\sf6_tracker` is
   untouched.

To verify the download, compare its SHA-256 with `SHA256SUMS.txt`:

```powershell
(Get-FileHash .\sf6_tracker-v0.3.0-win64.zip -Algorithm SHA256).Hash
```

The check can be turned off in Settings → Updates → "Check for updates at
launch". It runs once per launch, sends no user data (User-Agent
`sf6-tracker-update-check`, no cookies or tokens), and failures are shown only in
Settings.

**Downloaded-file mark:** extracting a downloaded zip marks every file as "from
the internet", and .NET Framework won't load marked DLLs by default. That broke
v0.2.0 ("Failed to resolve Python.Runtime.Loader.Initialize"). Since v0.2.1,
`scripts/build.ps1` puts `sf6_tracker.exe.config` (from `packaging/`) next to the
exe, with `loadFromRemoteSources` enabled for this app only. A test checks the
build still ships it.

**Windows SmartScreen:** the exe isn't code-signed, so the first launch of a new
download may show "Windows protected your PC". Choose More info → Run anyway.

## Verification log

2026-12-01, end to end against a local fake GitHub API (`SF6_TRACKER_UPDATE_API`):

- A 0.2.0 app with a v0.3.0 release available showed "SF6 Tracker v0.3.0 is
  available (you have v0.2.0)" after exactly one request
  (`/repos/jordanx8/sf6_tracker/releases/latest`, UA `sf6-tracker-update-check`).
- "What's new" showed the notes as plain text (`<b>` displayed literally, not rendered).
- × hid the banner for that run. Reloading the page made no extra request.
- "Skip this version" saved `0.3.0`. After a relaunch the app made one new
  request, still saw v0.3.0, and showed no banner.
- Release packaging run locally: the zip had 89 files with standard `/` paths and
  `sf6_tracker/sf6_tracker.exe`, the CRC check passed, and the SHA-256 matched
  `SHA256SUMS.txt`.
