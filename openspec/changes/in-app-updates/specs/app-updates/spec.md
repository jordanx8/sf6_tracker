# Spec Delta

## MODIFIED Requirements

### Requirement: Tagged releases are built and published
Pushing a version tag of the form `vMAJOR.MINOR.PATCH` SHALL build the Windows app (running the test suite) and publish a GitHub Release for that tag. The release SHALL have the packaged app as a zip, a SHA-256 checksum file, and a signature of that checksum file made with the project's release key attached.

#### Scenario: Release from a tag
- **WHEN** the tag `v0.2.0` is pushed to the repository
- **THEN** a GitHub Release named for `v0.2.0` is published with `sf6_tracker-v0.2.0-win64.zip`, `SHA256SUMS.txt` and `SHA256SUMS.txt.sig` attached

#### Scenario: Failing tests block the release
- **WHEN** a tag is pushed but the test suite fails during the build
- **THEN** no release is published for that tag

#### Scenario: Missing signing key blocks the release
- **WHEN** a tag is pushed but the release key isn't available to the build
- **THEN** no release is published for that tag

### Requirement: Newer release is announced
When the latest published release is newer than the running version, and the user hasn't skipped that version, the app SHALL show a notice with the new version, the running version, the release notes on request, and either "Update now" (when in-app updating is possible) or a link to the release page. Drafts and pre-releases SHALL NOT be announced.

#### Scenario: Update available
- **GIVEN** the running version is 0.1.0 and the latest release is v0.2.0
- **WHEN** the launch check completes
- **THEN** a notice reads that SF6 Tracker v0.2.0 is available (you have v0.1.0) and offers "What's new", "Update now" and "Skip this version"

#### Scenario: Already up to date
- **WHEN** the latest release is the same as or older than the running version
- **THEN** no notice is shown and Settings reports the app as up to date

## REMOVED Requirements

### Requirement: Notify only
**Reason**: The app now downloads, verifies and installs releases itself when the user clicks "Update now" (see `app-self-update`).
**Migration**: Opening the release page remains the fallback when in-app updating isn't possible; only `https://github.com/` addresses are opened, as before.
