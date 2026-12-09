# legacy-data-migration Specification

## Purpose

Preserves the user's existing LPP6 match history and season data by backing it up and importing it into the app's own store, losslessly and repeatably, so no history is lost when LPP6 goes out of service.

## Requirements

### Requirement: Source data is never modified
The system SHALL only read from the LPP6 installation folder and MUST NOT create, modify, or delete any file inside it.

#### Scenario: Import leaves LPP6 untouched
- **WHEN** the user runs an import from an LPP6 folder
- **THEN** every file in that folder has the same size, modification time, and content hash after the import as before it

### Requirement: Backup before import
Before importing, the system SHALL copy the LPP6 `user` folder into the app's data directory as a timestamped backup with a manifest listing each file's SHA-256 hash. The import SHALL read from this backup copy.

#### Scenario: Backup created with manifest
- **WHEN** an import starts
- **THEN** a new backup folder exists containing a copy of every file from the LPP6 `user` folder and a manifest whose hashes match the copied files

#### Scenario: Backup failure aborts import
- **WHEN** the backup cannot be completed (for example, insufficient disk space or a file cannot be read)
- **THEN** no data is imported and the user is shown the reason

### Requirement: Battle history import is lossless
The system SHALL import every row of the LPP6 `battle` table, preserving all original fields and their values exactly, and SHALL mark imported rows as originating from LPP6.

#### Scenario: All battles imported
- **GIVEN** an LPP6 battle store with N rows having distinct replay IDs
- **WHEN** the import completes successfully
- **THEN** the app's store contains a battle for each of those N replay IDs with field values identical to the source

#### Scenario: Placeholder values preserved
- **GIVEN** a source battle whose league point is -1
- **WHEN** it is imported
- **THEN** the stored value is -1, unchanged

### Requirement: Closed-season snapshots imported
The system SHALL import every closed-phase snapshot from LPP6's season store, keyed by season, type, and mode, preserving its content.

#### Scenario: Snapshots imported
- **GIVEN** LPP6 has snapshots for phases 0 through 13
- **WHEN** the import completes
- **THEN** the app shows per-character league data for each of those phases

### Requirement: Import is idempotent
Re-running the import SHALL NOT create duplicate battles or snapshots. It SHALL add only records not already present, identifying battles by replay ID.

#### Scenario: Second import adds nothing new
- **GIVEN** an import has already completed from the same source
- **WHEN** the user runs the import again
- **THEN** the battle count is unchanged and the result reports zero new battles

#### Scenario: Re-import picks up newer LPP6 matches
- **GIVEN** LPP6 recorded additional matches after the first import
- **WHEN** the user re-runs the import
- **THEN** only the additional matches are added

#### Scenario: Overlap with synced matches
- **GIVEN** a match was already stored by Buckler sync
- **WHEN** an import contains the same replay ID
- **THEN** the existing record is kept and no duplicate is created

### Requirement: Import is atomic and verified
The system SHALL apply an import as a single all-or-nothing operation and SHALL verify afterwards that every source battle is present with identical values. On any verification failure the system SHALL discard the import's changes and report the mismatch.

#### Scenario: Verification summary shown
- **WHEN** an import succeeds
- **THEN** the user sees the number of battles imported and skipped, the total win/loss/draw counts, and the earliest and latest match dates

#### Scenario: Verification failure rolls back
- **WHEN** post-import verification finds a missing or differing battle
- **THEN** the store is left as it was before the import and the user is shown which check failed

### Requirement: Import available on demand
The system SHALL offer the import from Settings and from a command-line entry point, defaulting the source to the LPP6 folder on the user's Desktop when present. The app SHALL NOT open the import by itself, including on first launch. When no matches are stored, screens SHALL tell the user they can import LPP6 history from Settings.

#### Scenario: First launch with an empty store
- **WHEN** the app launches with an empty store
- **THEN** no import dialog opens, and the screen says no matches are stored yet and that LPP6 history can be imported from Settings

#### Scenario: Import from Settings
- **WHEN** the user opens Settings and chooses "Import from LPP6..."
- **THEN** the import opens with the detected LPP6 folder path pre-filled

#### Scenario: Invalid source folder
- **WHEN** the user selects a folder that does not contain an LPP6 battle store
- **THEN** the import does not start and the user is told what file was expected
