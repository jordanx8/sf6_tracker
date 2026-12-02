# Proposal

## Why

Updating today means opening the release page, downloading the zip, closing the app and replacing the program folder by hand. That's enough friction that updates get put off. The app already knows when a newer release exists, so it can do the rest: download, check and swap in the new version with one click, keeping the user's data untouched.

## What Changes

- **BREAKING (spec):** the app is no longer notify-only. The update notice's "Download" becomes **Update now**, which downloads the release zip inside the app, shows progress, and installs it.
- Every download is checked before anything is replaced: its SHA-256 must match `SHA256SUMS.txt`, and `SHA256SUMS.txt` must carry a valid signature from the project's release key, whose public half is built into the app. A release without a valid signature can't be installed in-app; the notice falls back to opening the release page.
- Installing hands off to the new version's own updater: the app closes, the new copy waits for it to exit, swaps the program folder, keeps the old one as a backup, and relaunches. If the new version fails to start, the old folder is restored.
- User data (`%LOCALAPPDATA%\sf6_tracker`) is never touched by an update.
- If the program folder can't be written (for example under Program Files), the app says so and offers the release page instead.
- The release workflow signs `SHA256SUMS.txt` and attaches the signature (`SHA256SUMS.txt.sig`).
- "Skip this version", dismissing, the once-per-launch check and the "check at launch" setting are unchanged.

## Capabilities

### New Capabilities
- `app-self-update`: downloading, verifying and installing a release from inside the app, including the swap, rollback and the cases where in-app install isn't possible.

### Modified Capabilities
- `app-updates`: "Notify only" is removed; "Newer release is announced" offers "Update now"; "Tagged releases are built and published" adds the signed checksum file.

## Impact

- Backend: `updates.py` (asset URLs, download with progress, verification), a new `sf6_tracker apply-update` command, `/api/update` endpoints to start, follow and cancel an update, and the desktop shell (close the window for the hand-off).
- Frontend: `UpdateBanner.tsx` (Update now, progress, errors, fallback to the release page).
- Packaging and CI: `.github/workflows/release.yml` signs the checksums using a repository secret; a one-time key-generation script; `docs/releasing.md`.
- New runtime dependency for Ed25519 signature checks (`cryptography`).
- Network: downloads only from this repository's `github.com` release-asset URLs, following redirects only to GitHub's release-asset hosts.
