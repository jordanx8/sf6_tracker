# Design

## Context

See proposal.md for the motivation. Current state:

- The version is `0.1.0`, duplicated in `backend/pyproject.toml` and `backend/sf6_tracker/__init__.py`.
- `scripts/build.ps1` builds the frontend, runs the backend tests and packages a PyInstaller one-folder app into `dist/sf6_tracker/`.
- The app has a local FastAPI server, an SSE event bus, `settings.json` persistence, and a pywebview window with a small JS bridge (`window.pywebview.api`).
- The GitHub remote is `jordanx8/sf6_tracker`, currently private.

## Goals / Non-Goals

**Goals:**
- Cutting a release is one tag push; the version in the app always equals the tag.
- One update check per launch, which never delays startup and never breaks the app when it fails.

**Non-Goals:**
- Installing updates, checking repeatedly, or supporting private repositories.

## Decisions

### D1. Version source
`sf6_tracker/__init__.py` holds `__version__`. `pyproject.toml` declares `dynamic = ["version"]`, reading it from `sf6_tracker.__version__`. The release workflow rewrites `__version__` from the tag (`v0.2.0` becomes `0.2.0`) before building, so every release's exe reports exactly its tag. Locally built copies report whatever `__init__.py` says.

### D2. Release workflow
`.github/workflows/release.yml` runs on `push` of tags matching `v*.*.*` on `windows-latest`. It:
1. checks out the code and sets up Python and Node
2. stamps the version
3. installs the backend (`pip install -e backend[dev]`)
4. runs `scripts/build.ps1`, which runs the tests and builds the app
5. zips `dist/sf6_tracker` as `sf6_tracker-<tag>-win64.zip`
6. writes `SHA256SUMS.txt`
7. creates the GitHub Release for the tag with both files attached and auto-generated release notes

The workflow needs `contents: write` permission. A tag whose name doesn't match the pattern does nothing.
- *Alternative:* building locally and uploading by hand. Rejected because it is error-prone and the version could drift from the tag.

### D3. Launch-time check
On startup (desktop app and `serve`), if `settings.update.check_on_launch` is true, a background thread calls `GET https://api.github.com/repos/<repo>/releases/latest` once:
- **Request:** `Accept: application/vnd.github+json`, `User-Agent: sf6-tracker-update-check`, and a 5-second timeout. The repo defaults to `jordanx8/sf6_tracker` and can be overridden with `SF6_TRACKER_UPDATE_REPO`.
- **Result kept in memory:** `latest` (the tag without its `v`), `url` (the release page), `notes` (the release body), `published_at` and `checked_at`, and `error` if the request failed.
- **Version comparison:** compare as numeric `major.minor.patch`. Anything that can't be parsed is treated as "not newer".
- **When the window can see it:** the result is published as an `update_status` SSE event and served at `GET /api/update`. The window may load before the check finishes, so the UI reads the endpoint and also listens for the event.

GitHub's `releases/latest` already excludes drafts and pre-releases. Failures (offline, 404 while the repo is private, 403 when rate-limited) are logged at INFO and shown only in Settings ("Couldn't check for updates"), never as a banner.

### D4. Notification
A dismissible banner sits at the top of the app window when `available` is true and the version isn't the skipped one. It shows "SF6 Tracker v0.2.0 is available (you have v0.1.0)" with three actions:
- **What's new:** opens a dialog with the release notes as plain text, line breaks kept and nothing rendered as HTML.
- **Download:** opens the release page in the system browser, through a new `open_url` method on the pywebview bridge (`webbrowser.open`), or `window.open` in a normal browser. Only `https://github.com/` URLs are opened.
- **Skip this version:** saves `settings.update.skipped_version`.

Dismissing the banner hides it for this run only, so it reappears at the next launch until you update or skip.

### D5. Settings
`settings.update = { check_on_launch: true, skipped_version: null }`. The Settings dialog shows the current version, the "Check for updates at launch" switch, and the last check's result (up to date, available, or couldn't check).

## Risks / Trade-offs

- [The repo is private, so every check 404s] → Treated as "couldn't check" with no banner. `docs/releasing.md` says the repo must be public.
- [GitHub rate limit (60 requests an hour per IP)] → One request per launch is far below it, and a 403 is handled like any other failure.
- [Release notes containing HTML or script] → Rendered as plain text only.
- [The download link could point somewhere unexpected] → Only `https://github.com/` URLs are opened.
- [The runner image lacks the WebView2 runtime, failing one machine-check test] → That test is skipped when `CI` is set.

## Migration Plan

Ship as version 0.2.0: tag `v0.2.0` once this change is merged and the repo is public. Copies older than 0.2.0 have no update check, so you update to 0.2.0 by hand once; from then on the app announces new releases itself.
