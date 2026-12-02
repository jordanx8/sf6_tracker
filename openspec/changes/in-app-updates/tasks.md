# Tasks

## 1. Signed releases

- [x] 1.1 Add `cryptography` to the backend dependencies and confirm the PyInstaller build still packages and launches. Verify with `scripts\build.ps1`, then start the built exe.
- [x] 1.2 Add `scripts/make_release_key.py`. It generates an Ed25519 key pair, prints the private key once for the GitHub secret, and writes the public key into `backend/sf6_tracker/release_key.py`. Document the one-time setup and key rotation in `docs/releasing.md`. Verify by running it into a temp folder and checking that a signature made with the private key verifies against the written public key.
- [x] 1.3 Add `scripts/sign_checksums.py`, which signs `release/SHA256SUMS.txt` from the `RELEASE_SIGNING_KEY` environment variable, writes `SHA256SUMS.txt.sig`, and exits non-zero when the key is missing. Add backend tests for signing and for the missing-key failure, and verify them with `pytest`.
- [ ] 1.4 Add a signing step to `.github/workflows/release.yml` that uses the secret, and attach the `.sig` file. Verify with a test tag on a fork or a throwaway tag: the release has three assets and the signature verifies locally.

## 2. Download and verification (backend)

- [x] 2.1 Extend the latest-release parsing in `updates.py` to keep the zip, checksum and signature asset URLs. Accept only this repository's `https://github.com/<repo>/releases/download/` URLs, and follow redirects only to GitHub's release-asset hosts. Verify with unit tests that cover a foreign host and missing assets.
- [x] 2.2 Add a verifier that checks the signature of `SHA256SUMS.txt` against the built-in key and the zip's SHA-256 against its line. Verify with tests for: valid, tampered zip, tampered checksum file, bad signature and missing line.
- [x] 2.3 Add a streaming download to `%LOCALAPPDATA%\sf6_tracker\updates\vX.Y.Z\`. Allow only the hosts above when following redirects, publish `update_progress` events, support cancelling, and delete partial files on failure or cancel. Verify with tests using a mock transport, covering progress, cancel cleanup and a redirect to a disallowed host.
- [x] 2.4 Add safe extraction to `staged\`: reject absolute paths and `..` entries, and require `sf6_tracker\sf6_tracker.exe`. Verify with tests using crafted zip-slip and missing-exe archives.
- [x] 2.5 Add `can_self_update`: packaged build, and the install folder and its parent writable by a probe file. Return a reason when false. Verify with tests for a read-only folder and a dev checkout.
- [x] 2.6 Add `POST`/`DELETE /api/update/install` and the `install` state on `GET /api/update`, with a 409 while an install is running. Verify with API tests, and regenerate the frontend API types with `npm run gen:api`.

## 3. Swap, relaunch and rollback

- [x] 3.1 Add the `sf6_tracker apply-update --target --pid` command (design D4):
  - wait for the pid to exit
  - rename the target to `.old-vCURRENT`
  - copy the staged build to `<target>.new`, then rename it into place (the staged folder can't be renamed while `apply-update` runs from it)
  - relaunch with `--after-update`

  Verify with tests against temp folders and a dummy process, covering the copy-then-rename swap and a swap that fails part-way (the old folder is restored).
- [x] 3.2 Add the rollback watch (design D5). If the relaunched app exits with an error within 30 s, restore `.old-vCURRENT`, relaunch it and record `last_update.json` with `ok:false`. Verify with a test where the "new exe" is a script that exits 1.
- [x] 3.3 On `--after-update`, once the UI has loaded, record success and remove `.old-*` (`updates\vX.Y.Z\` goes on the next launch, since `apply-update` still runs from it). On the next launch after a failed update, show the one-time "update didn't start" notice. Verify with backend tests on `last_update.json` and a frontend test of the notice.
- [x] 3.4 Wire the hand-off in `desktop.py`. When the install state is `ready`, start the staged exe with `apply-update`, then close the window and exit. Verify that the backend tests cover the command line built.

## 4. Notice UI

- [x] 4.1 Change the notice in `UpdateBanner.tsx`:
  - "Update now" when `can_self_update` is true, otherwise "Download" with the reason
  - while working: a progress bar and Cancel
  - on errors: the reason, plus Try again and Open release page

  Verify with component tests for each state.
- [x] 4.2 Update the Settings → Updates section to show install progress and the last update's result. Verify with a component test.

## 5. Integration

- [x] 5.1 Test end to end against the local fake GitHub API (extend `local/fake_github.py` to serve a signed release built from the current tree). Update a packaged copy from version N to N+1 in a temp folder. Verify that it relaunches as N+1, the user data directory is unchanged byte for byte, and the backup folder is removed.
- [x] 5.2 Repeat with a release whose exe exits immediately. Verify that the previous version is restored and shows the "update didn't start" notice.
- [x] 5.3 Update `docs/releasing.md` ("How users update"), the README's updating section and `CHANGELOG.md`. Note there that v0.3.x users install this version manually once. Verify that the docs describe the actual flow.

## Workflow follow-up

- Set the `RELEASE_SIGNING_KEY` repository secret on GitHub before the first signed release (the user does this; the private key must never be committed).
- Archive the change after review, syncing `app-updates` and the new `app-self-update` spec.
