# Spec Delta

## Purpose

Lets the user install a newer SF6 Tracker release from inside the app with one click, verifying the download and keeping a working copy of the app at every step.

## ADDED Requirements

### Requirement: Install a release from the notice
When a newer release is announced and in-app updating is possible, the notice SHALL offer "Update now". Clicking it SHALL download that release's zip inside the app, showing progress, and SHALL allow cancelling the download.

#### Scenario: Update now
- **GIVEN** v0.4.0 is announced and the running version is 0.3.1
- **WHEN** the user clicks "Update now"
- **THEN** the zip downloads with visible progress, and the user can cancel it

#### Scenario: Cancel
- **WHEN** the user cancels a download in progress
- **THEN** the download stops, the partial file is removed, and the notice offers "Update now" again

### Requirement: Only verified builds are installed
The app SHALL install a downloaded release only if the zip's SHA-256 matches the release's checksum file and the checksum file carries a valid signature from the project's release key built into the app. Otherwise it SHALL NOT change the installed app.

#### Scenario: Tampered download
- **WHEN** the downloaded zip's SHA-256 doesn't match the checksum file
- **THEN** nothing is installed, the download is deleted, and the notice reports that the download failed verification

#### Scenario: Unsigned release
- **WHEN** the release has no valid signature for its checksum file
- **THEN** "Update now" is not offered and the notice offers the release page instead

### Requirement: Swap and relaunch
After verification, the app SHALL close, replace its program folder with the new version, and start the new version. The previous version SHALL be kept until the new version has started successfully.

#### Scenario: Successful update
- **GIVEN** a verified v0.4.0 download
- **WHEN** the install completes
- **THEN** the app restarts as v0.4.0 in the same folder, and the previous version's backup is removed

### Requirement: Failed update restores the previous version
If the new version fails to start after the swap, the app SHALL restore the previous version, start it, and tell the user the update didn't start.

#### Scenario: New version crashes on start
- **GIVEN** the swap to v0.4.0 completed
- **WHEN** v0.4.0 exits with an error before it finishes starting
- **THEN** the previous version is restored and launched, and it shows that the update to v0.4.0 didn't start, with a link to the release page

### Requirement: User data is untouched
An update SHALL NOT modify, move or delete the match store, backups, login session, settings or logs in the user data directory.

#### Scenario: Data after update
- **WHEN** the app updates from v0.3.1 to v0.4.0
- **THEN** every stored match and setting is present and unchanged in v0.4.0

### Requirement: Fall back when in-app update isn't possible
If the program folder can't be written, or the app isn't running from a packaged build, the notice SHALL offer the release page ("Download") instead of "Update now", with a short reason.

#### Scenario: Read-only install folder
- **GIVEN** the app is installed under a folder the user can't write to
- **WHEN** a newer release is announced
- **THEN** the notice offers "Download", which opens the release page, and says the app's folder can't be updated in place

### Requirement: Downloads come only from the project's GitHub releases
The app SHALL download update files only from this repository's release assets on `github.com` and GitHub's release-asset download host, and SHALL send no user data with those requests.

#### Scenario: Asset hosted elsewhere
- **WHEN** a release lists an asset URL outside GitHub
- **THEN** the app doesn't download it and offers the release page instead
