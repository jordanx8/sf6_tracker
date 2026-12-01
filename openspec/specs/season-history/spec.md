# season-history Specification

## Purpose

Maintains the calendar of SF6 ranked phases and the user's per-character league results for each closed phase, and provides phase-based date filtering to the rest of the app.

## Requirements

### Requirement: Phase calendar
The system SHALL maintain the start and end time of every phase, seeded from LPP6's phase calendar. When Buckler reports a phase not yet known, the system SHALL add it.

#### Scenario: Match mapped to phase
- **GIVEN** a match played at a time within Phase 13's start and end
- **WHEN** any screen filters by Phase 13
- **THEN** that match is included

#### Scenario: New phase begins
- **WHEN** Buckler reports a current phase id higher than any known phase
- **THEN** the new phase becomes selectable in phase filters

### Requirement: Current phase default
Phase filters SHALL default to the current phase, and SHALL also offer "all time" and a custom date range.

#### Scenario: Default selection
- **WHEN** the user opens a screen with a phase filter for the first time
- **THEN** the current phase is selected

### Requirement: Closed-phase snapshots
The season history screen SHALL show, for each closed phase, the user's per-character league results as recorded at the end of the phase: the characters played, their league or rank, LP, and MR.

#### Scenario: View an imported phase
- **WHEN** the user opens Phase 10 in season history
- **THEN** the per-character results imported from LPP6 for Phase 10 are shown

### Requirement: Snapshot captured when a phase closes
When the system detects that a phase has ended, it SHALL store a snapshot of the user's per-character league results for that phase if one does not already exist.

#### Scenario: Phase rollover
- **GIVEN** the app is syncing when Phase 14 ends and Phase 15 begins
- **WHEN** the next sync cycle runs
- **THEN** a Phase 14 snapshot is stored and appears in season history

### Requirement: Phase summary from local matches
For each phase, the season history screen SHALL also show totals computed from local match history: matches played by battle type, wins, losses, and win rate per character.

#### Scenario: Phase totals
- **WHEN** the user views Phase 13
- **THEN** per-character match counts and win rates for Phase 13 are shown alongside the snapshot
