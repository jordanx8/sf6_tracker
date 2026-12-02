# Releasing SF6 Tracker

Releases are built by GitHub Actions when you push a version tag. When the app
starts, it checks GitHub once for a newer release and shows a notice if there
is one. Nothing is downloaded until the user clicks **Update now**, and the app
installs only builds signed with the project's release key.

## One-time setup

**Create the release signing key.** The app installs an update only if the
release's `SHA256SUMS.txt` carries an Ed25519 signature that matches the public
key built into it (`backend/sf6_tracker/release_key.py`).

1. Generate the key pair. Write the private key to a file outside the repository:
   ```powershell
   .venv\Scripts\python scripts\make_release_key.py --private-out $HOME\sf6_tracker-RELEASE_SIGNING_KEY.txt
   ```
   This rewrites `backend/sf6_tracker/release_key.py` with the public key. Commit that file.
2. On GitHub, open the repository → Settings → Secrets and variables → Actions →
   New repository secret. Name it `RELEASE_SIGNING_KEY` and paste the file's
   contents.
3. Delete the file. Never commit the private key or paste it anywhere else.

The release workflow fails if the secret is missing or doesn't match the public
key in the tagged commit, so an unsigned release can't be published by accident.

**Rotating the key** (only if the private key leaks or is lost): run step 1 again,
update the secret, and release. Apps already installed still trust the old key,
so they refuse the release signed with the new key ("The release's signature
isn't valid") and offer **Open release page**. Their users update manually once.
After that, in-app updates resume with the new key.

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
5. `scripts/sign_checksums.py` signs `SHA256SUMS.txt` with the
   `RELEASE_SIGNING_KEY` secret and writes `release/SHA256SUMS.txt.sig`. It fails
   if the secret is missing or doesn't match `release_key.py`.
6. `scripts/release_notes.py <tag>` takes the tag's section of `CHANGELOG.md`
   as `release/NOTES.md`.
7. Publishes a GitHub Release for the tag with the zip, `SHA256SUMS.txt`,
   `SHA256SUMS.txt.sig` and those notes. Edit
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

1. At launch, a banner says "SF6 Tracker v0.6.0 is available (you have v0.5.0)".
   **What's new** shows the release notes. **Skip this version** hides that
   version for good; newer ones are still announced. **×** hides the banner until
   the next launch.
2. **Update now** downloads the release inside the app, with a progress bar and
   **Cancel**. Files come only from this repository's GitHub release assets and
   are saved under `%LOCALAPPDATA%\sf6_tracker\updates\vX.Y.Z\`.
3. The app checks the signature of `SHA256SUMS.txt` against its built-in key and
   the zip's SHA-256 against that file, then extracts the zip there. If anything
   fails (offline, checksum mismatch, bad signature), the download is deleted and
   the banner shows the reason with **Try again** and **Open release page**.
4. The banner says "Restarting…". The app starts the new build's `apply-update`
   command and closes. `apply-update` waits for it to exit, copies the new build
   next to the program folder, renames the old folder to
   `sf6_tracker.old-vX.Y.Z` and the new one into place, and starts the new version.
5. Once the new version's window has loaded, it deletes the old folder. The
   download folder is deleted at the next launch.
6. If the new version exits with an error within 30 seconds, `apply-update` puts
   the old folder back and starts it, and the old version shows "The update to
   vX.Y.Z didn't start, so vA.B.C was restored" once.

`apply-update` logs to `%LOCALAPPDATA%\sf6_tracker\logs\update.log`. The match
store, backups, login session, settings and logs are never touched.
**Settings → Updates** shows the progress of a running install and the result of
the last one.

**When "Update now" isn't offered**, the banner shows **Download** (opens the
release page) with the reason:
- the app runs from source, not the packaged build;
- the program folder or its parent isn't writable (for example under `Program Files`);
- the release isn't signed (published before v0.5.0, or the signing step was skipped).

To update by hand, close SF6 Tracker, download the zip, and replace the program
folder with the extracted `sf6_tracker` folder. Data in
`%LOCALAPPDATA%\sf6_tracker` is untouched. Versions up to v0.4.0 can't update
themselves, so their users install v0.5.0 this way once.

To verify a manual download, compare its SHA-256 with `SHA256SUMS.txt`:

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

2026-12-02, in-app update end to end against the local fake GitHub API, with packaged
builds signed by a throwaway test key (`local/fake_github.py RELEASE_DIR TAG`):

- A 0.9.0 copy in a temp folder showed **Update now** for v0.9.1, downloaded it
  (through a redirect, like GitHub's asset host), verified it and restarted as 0.9.1
  within about 5 seconds. The `.old-v0.9.0` backup was removed once the window
  loaded, and `updates\v0.9.1` at the next launch. `tracker.db` and settings were
  byte-for-byte unchanged.
- With a v0.9.2 release whose exe exits with code 3, `apply-update` restored 0.9.0
  about a second later and started it. It showed "The update to v0.9.2 didn't start,
  so v0.9.0 was restored" once. No `.old`, `.new` or `.failed` folders were left behind.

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
