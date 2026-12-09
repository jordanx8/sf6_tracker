# Spec Delta

## REMOVED Requirements

### Requirement: Import available on first run and on demand
**Reason**: The app no longer opens the import by itself on first launch; it is offered only from Settings and the command line.
**Migration**: Replaced by "Import available on demand" below. Users open the import from Settings → "Import from LPP6..." or run `sf6_tracker import-lpp6`.

## ADDED Requirements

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
