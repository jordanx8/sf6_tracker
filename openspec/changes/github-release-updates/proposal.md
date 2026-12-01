# Proposal

## Why

SF6 Tracker is distributed as a folder you copy and run, so nothing tells you when a newer build exists. Updating today means rebuilding locally. With the code moving to a public GitHub repository, releases can be built there and announced to the app, so you always know when a new version is out and where to get it.

## What Changes

- **Release pipeline:** pushing a version tag (for example `v0.2.0`) to GitHub builds the Windows app in GitHub Actions (tests included), zips it, and publishes a GitHub Release with the zip and a SHA-256 checksum file.
- **Single version source:** the app's version lives in one place, and the release pipeline stamps it from the tag.
- **Update check at launch only:** when the app starts, it asks GitHub for the latest published release, once. It never checks again while running and never checks in the background.
- **Notify only:** when a newer release exists, the app shows a banner with the new version, its release notes, a link to the release page, and "Skip this version". It does not download or install anything.
- **Setting:** "Check for updates at launch" (on by default), plus the current version and the result of the last check, in Settings.

Out of scope: downloading or installing updates from inside the app, code signing, pre-release channels, and checking more than once per launch.

## Capabilities

### New Capabilities

- `app-updates`: Publishing versioned releases to GitHub, and the app's launch-time check that tells the user when a newer release is available.

### Modified Capabilities

None.

## Impact

- **New files:** `.github/workflows/release.yml`, `docs/releasing.md`, a backend update-check module, and a frontend update banner.
- **Backend:** a new `/api/update` endpoint and an `update` section in settings. The version moves to `sf6_tracker/__init__.py` as the single source, with `pyproject.toml` reading it from there.
- **Network:** one unauthenticated HTTPS request to `api.github.com` per launch, with a generic User-Agent and no user data. If it fails (offline, rate-limited), the app continues normally.
- **Repository:** `jordanx8/sf6_tracker` must be public for the check to work. While it's private, GitHub answers 404 and the app treats that as "no update information".
