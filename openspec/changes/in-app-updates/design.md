# Design

## Context

- The update check (`backend/sf6_tracker/updates.py`) fetches `releases/latest` once per launch and exposes the status at `/api/update`.
- The notice (`UpdateBanner.tsx`) opens the release page through `JsApi.open_url`, which only allows `https://github.com/`.
- Releases are one-folder PyInstaller builds zipped as `sf6_tracker-vX.Y.Z-win64.zip`, which extracts to `sf6_tracker\…`, with `SHA256SUMS.txt` beside them.
- A running exe and its loaded DLLs can't be replaced on Windows, so the running app can't overwrite its own folder.

## Goals / Non-Goals

**Goals:**
- One-click update that can't install a tampered or corrupted build.
- Never leave the user without a working app: any failure keeps or restores the current version.
- No change to user data or settings.

**Non-Goals:**
- Background or automatic updates without a click.
- Delta or patch updates. The full zip (about 25 MB) is fine.
- Downgrades, pre-release channels and code signing of the exe (SmartScreen behaviour is unchanged).

## Decisions

### D1. Verify with a signed checksum file

The release workflow signs `SHA256SUMS.txt` with an Ed25519 private key held as the repository secret `RELEASE_SIGNING_KEY`, and attaches `SHA256SUMS.txt.sig`. The app embeds the public key (`backend/sf6_tracker/release_key.py`). Before installing, the app:
1. checks the signature of `SHA256SUMS.txt`
2. checks that the zip's SHA-256 matches the line for its file name

A missing or invalid signature means "can't update in-app": the notice offers the release page instead.

- **Why sign at all:** a checksum from the same release only catches corruption. Anyone able to change the release assets could replace both files. With a key that never leaves the secrets store, a takeover of the release assets alone can't push code to users.
- **Alternatives:**
  - Trusting HTTPS plus the checksum. Rejected: it doesn't protect against a compromised account or token.
  - Authenticode signing of the exe. Rejected for now: it needs a paid certificate.
- **Library:** `cryptography` (Ed25519). It is widely used, ships wheels for Windows, and PyInstaller has hooks for it.

### D2. Download

- The asset URLs come from the `assets` list in the same `releases/latest` response. No extra request is made until the user clicks.
- Asset URLs must be this repository's `https://github.com/<repo>/releases/download/` URLs.
- The client follows redirects only to `github.com` and GitHub's release-asset hosts (`release-assets.githubusercontent.com`, where GitHub redirects downloads today, and the older `objects.githubusercontent.com`).
- The download streams to `%LOCALAPPDATA%\sf6_tracker\updates\vX.Y.Z\` and reports progress over the existing event stream (`update_progress`).
- It can be cancelled, and a cancelled or failed download leaves nothing behind.

### D3. Staging

After verification, the app extracts the zip into `updates\vX.Y.Z\staged\`. It rejects archive entries with absolute paths or `..` (zip-slip), and checks that `staged\sf6_tracker\sf6_tracker.exe` exists.

### D4. Hand-off and swap (the new version installs itself)

1. The running app starts `staged\sf6_tracker\sf6_tracker.exe apply-update --target <install dir> --pid <own pid>`, then closes its window and exits.
2. `apply-update` (in the new build) waits for that pid to exit (60 s timeout).
3. It renames `<install dir>` to `<install dir>.old-vCURRENT`.
4. It copies the staged build into a sibling `<install dir>.new`, then renames that into `<install dir>`.
5. It starts the new `<install dir>\sf6_tracker.exe --after-update vCURRENT` and exits.

Running the swap from the staged copy means no separate updater binary to maintain, and the process doing the swap never runs from the folder being replaced. Renaming (rather than deleting) the old folder makes rollback a rename back.

**Copying, not moving, the staged folder:** `apply-update` runs from `staged\sf6_tracker\sf6_tracker.exe`, and Windows refuses to rename a folder while an exe inside it is running (checked on the v0.4.0 build: "Access to the path is denied"). So the build is always copied into a sibling `<install dir>.new` first, then renamed into place. The sibling is on the install folder's drive, so the final rename works even when `%LOCALAPPDATA%` is on another drive. The staged copy is removed by the next launch.

**Single instance:** while `apply-update` runs, the single-instance mutex is still held by the old app until it exits. `apply-update` doesn't take the mutex, so it doesn't block the relaunch.

### D5. Health check and rollback

- **Success:** the relaunched app passes `--after-update`. Once its window has loaded the UI, it writes `updates\last_update.json` (`{"from":…, "to":…, "ok":true}`) and deletes `<install dir>.old-*`. `updates\vX.Y.Z\` is deleted on the next launch instead, because `apply-update` is still running from it during the 30 s watch.
- **Failed start:** if the new app exits early or never signals success, the user's next launch is still the new exe. So `apply-update` keeps watching for 30 s after relaunch. If the new process exits with an error in that time, before it has recorded success, it moves the failed folder aside, renames `.old-vCURRENT` back, relaunches the old version, and records `{"ok":false}`.
- **Notice:** the restored old version shows "The update to vX.Y.Z didn't start, so v… was restored" once, with a link to the release page.

### D6. When in-app update isn't possible

Before downloading, the app checks:
- that the install folder and its parent are writable, by creating and removing a probe file
- that it is running from a packaged build, not a dev checkout

If either check fails, "Update now" is replaced by "Download", which opens the release page as today, with a one-line reason in the notice.

### D7. API and UI

**Endpoints:**
- `POST /api/update/install` starts the download, verification and staging. It returns 409 if an install is already running.
- `DELETE /api/update/install` cancels.
- `GET /api/update` gains `install: {state: idle|downloading|verifying|ready|failed, progress, error}` and `can_self_update`.
- When the install state reaches `ready`, the desktop shell runs the hand-off from D4.

**Notice:**
- During the download it shows a progress bar and a Cancel button.
- On failure it shows the reason (offline, checksum mismatch, bad signature) with **Try again** and **Open release page**.

## Risks / Trade-offs

- **Lost signing key:** the secret could be lost or rotated. Rotate by shipping a release (installed manually, or in-app while the old key still signs it) that embeds the new public key. The process is documented in `docs/releasing.md`.
- **Antivirus or open handles:** these may lock files during the swap. Every step is a rename that can be undone, and on any failure `apply-update` restores the old folder and relaunches it.
- **Folder name:** the install folder may be named something other than `sf6_tracker`. `apply-update` works on the folder the old exe ran from (`--target`), whatever its name.
- **Older versions:** v0.3.x and earlier can't self-update. Users get to the first version with this feature the manual way. The changelog should say so.
- **Larger download:** `cryptography` adds a few MB to the download. This is acceptable for the security it buys.

## Migration Plan

1. Generate the key pair once with `scripts/make_release_key.py`. Store the private key as the GitHub secret `RELEASE_SIGNING_KEY` and commit the public key.
2. Ship the first version with this feature. It is installed manually, as today.
3. From then on, releases install in-app.

**Rollback of the feature:** ship a release that turns `can_self_update` off. The notice falls back to the release page.
