# app-updates Specification

## Purpose

Tells the user when a newer version of SF6 Tracker has been published on GitHub, and makes publishing a version a single tagged push, so updates are easy to find without the app ever installing anything itself.

## Requirements

### Requirement: Tagged releases are built and published
Pushing a version tag of the form `vMAJOR.MINOR.PATCH` SHALL build the Windows app (running the test suite) and publish a GitHub Release for that tag. The release SHALL have the packaged app as a zip and a SHA-256 checksum file attached.

#### Scenario: Release from a tag
- **WHEN** the tag `v0.2.0` is pushed to the repository
- **THEN** a GitHub Release named for `v0.2.0` is published with `sf6_tracker-v0.2.0-win64.zip` and `SHA256SUMS.txt` attached

#### Scenario: Failing tests block the release
- **WHEN** a tag is pushed but the test suite fails during the build
- **THEN** no release is published for that tag

### Requirement: Released app reports its tag version
The app built for a release SHALL report the same version as the release tag, without the leading "v".

#### Scenario: Version shown in settings
- **GIVEN** the app was downloaded from the `v0.2.0` release
- **WHEN** the user opens Settings
- **THEN** the version is shown as 0.2.0

### Requirement: Update check runs once at launch
When "Check for updates at launch" is on, the app SHALL ask GitHub for the latest published release once, when the app starts. It SHALL NOT check again while running. The check SHALL NOT delay the app opening, and SHALL send no user data.

#### Scenario: Check on startup
- **WHEN** the app is launched with the setting on
- **THEN** exactly one request for the latest release is made during that run

#### Scenario: Setting turned off
- **WHEN** the app is launched with "Check for updates at launch" off
- **THEN** no update request is made

### Requirement: Newer release is announced
When the latest published release is newer than the running version, and the user hasn't skipped that version, the app SHALL show a notice with the new version, the running version, the release notes on request, and a link to the release page. Drafts and pre-releases SHALL NOT be announced.

#### Scenario: Update available
- **GIVEN** the running version is 0.1.0 and the latest release is v0.2.0
- **WHEN** the launch check completes
- **THEN** a notice reads that SF6 Tracker v0.2.0 is available (you have v0.1.0) and offers "What's new", "Download" and "Skip this version"

#### Scenario: Already up to date
- **WHEN** the latest release is the same as or older than the running version
- **THEN** no notice is shown and Settings reports the app as up to date

### Requirement: Notify only
The app SHALL NOT download or install updates. "Download" SHALL open the GitHub release page in the system browser, and only `https://github.com/` addresses SHALL be opened.

#### Scenario: Download opens the browser
- **WHEN** the user clicks "Download" on the notice
- **THEN** the release page opens in the default web browser and the app keeps running unchanged

### Requirement: Skip or dismiss a version
"Skip this version" SHALL stop that version from being announced at later launches; a newer version SHALL still be announced. Dismissing the notice SHALL hide it for the current run only.

#### Scenario: Skipped version stays quiet
- **GIVEN** the user skipped v0.2.0
- **WHEN** the app is launched again and v0.2.0 is still the latest release
- **THEN** no notice is shown

#### Scenario: Newer than skipped
- **GIVEN** the user skipped v0.2.0
- **WHEN** v0.3.0 is released and the app is launched
- **THEN** the notice announces v0.3.0

### Requirement: Failed checks are quiet
If the update check fails (no network, repository not public, rate limited), the app SHALL work normally, show no notice, and report "Couldn't check for updates" in Settings.

#### Scenario: Offline launch
- **WHEN** the app launches without network access
- **THEN** no notice appears and Settings shows that the last check failed
