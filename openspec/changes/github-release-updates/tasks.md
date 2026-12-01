# Tasks

## 1. Version

- [x] 1.1 Make `sf6_tracker/__init__.py` the single version source (`pyproject.toml` dynamic version) and bump it to `0.2.0`; verify `python -c "import sf6_tracker; print(sf6_tracker.__version__)"` and `/api/health` both report 0.2.0
- [x] 1.2 Add `scripts/set_version.py <tag>` to stamp `__version__` from a `vX.Y.Z` tag, rejecting other forms; verify with a unit test

## 2. Launch-time update check (backend)

- [x] 2.1 Add the `update` settings section (`check_on_launch` true, `skipped_version` null); verify with a settings test that defaults load and a patch round-trips
- [x] 2.2 Implement the version comparison and the release check (one GET to the latest-release endpoint, generic User-Agent, 5 s timeout, failures captured); verify with MockTransport tests for newer, same, older, unparseable, 404 and network error
- [x] 2.3 Run the check once in a background thread at startup (desktop and `serve`) when enabled, publish an `update_status` event, and serve `GET /api/update`; verify with tests that exactly one request is made when enabled and none when disabled
- [x] 2.4 Add `open_url` to the desktop JS bridge, allowing only `https://github.com/` URLs; verify with a unit test that other URLs are refused

## 3. Update notice (frontend)

- [x] 3.1 Build the update banner (new and current version, What's new, Download, Skip this version, dismiss for this run) that reads `/api/update` and listens for `update_status`; verify with component tests for available, skipped, newer-than-skipped, up to date and failed
- [x] 3.2 Show the release notes as plain text in a dialog; verify with a test that HTML in the notes is shown as text, not rendered
- [x] 3.3 Add a Settings section with the current version, the "Check for updates at launch" switch and the last check result; verify the switch persists across a restart

## 4. Release pipeline

- [x] 4.1 Add `.github/workflows/release.yml` (tag `v*.*.*`, windows-latest, stamp version, build with tests, package with `scripts/package_release.py`, publish release); verify the workflow file is valid YAML and that its steps run locally in order, producing a zip with standard paths whose checksum matches
- [x] 4.2 Skip the machine-specific WebView2 presence test when `CI` is set; verify the backend tests pass with `CI=true`

## 5. Docs and verification

- [x] 5.1 Write `docs/releasing.md` (make the repo public, tag and push, what the workflow produces, how users update, SmartScreen note) and link it from the README; verify the documented commands match the workflow
- [x] 5.2 End-to-end check against a local fake GitHub API: a 0.2.0 app sees a v0.3.0 release, shows the notice, and skipping hides it on the next launch; record the result in `docs/releasing.md`

## Workflow follow-up

- Make `jordanx8/sf6_tracker` public, then push the `v0.2.0` tag to publish the first release (done by you, not as part of this change).
