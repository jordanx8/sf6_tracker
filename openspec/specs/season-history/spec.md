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
The season history screen SHALL show, for each closed phase, the user's per-character league results as recorded at the end of the phase: the characters played, their league or rank, LP, MR, and peak MR for the phase (following the phase peak MR source rules).

#### Scenario: View an imported phase
- **WHEN** the user opens Phase 10 in season history
- **THEN** the per-character results imported from LPP6 for Phase 10 are shown

#### Scenario: Peak MR column
- **GIVEN** Buckler reported a Phase 13 peak of 1,740 MR for AKUMA, who finished at 1,725
- **WHEN** the user opens Phase 13 in the Calendar
- **THEN** AKUMA's row shows MR 1,725 and Peak MR 1,740

#### Scenario: Peak from matches for an older phase
- **GIVEN** Buckler has no peak data for Phase 10
- **WHEN** the user opens Phase 10
- **THEN** each character's Peak MR is the highest MR in the stored Phase 10 matches, marked as coming from matches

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

### Requirement: Phase timeline picker
The Calendar screen SHALL let the user pick a phase from a horizontal timeline of phases, newest first, with the current phase selected by default.

#### Scenario: Pick an older phase
- **WHEN** the user picks Phase 12 on the timeline
- **THEN** the heatmap, hour strip, totals and snapshot all switch to Phase 12

### Requirement: Play-calendar heatmap
The Calendar screen SHALL show every day of the selected phase as a cell in a weeks-by-weekdays grid. Each cell SHALL be colored by that day's win rate and faded by the number of matches, with days without matches marked as empty. Hovering a day SHALL show its date, match count and record.

#### Scenario: Day details
- **GIVEN** the user played 9 matches on Nov 30 and went 6-3
- **WHEN** the user hovers the Nov 30 cell
- **THEN** it shows Nov 30, 9 matches, 6-3, 67%

#### Scenario: Rest day
- **WHEN** no matches were played on a day
- **THEN** that day's cell is shown as empty

### Requirement: Hour-of-day distribution
The Calendar screen SHALL show how many matches the user played in each hour of the day (local time) in the selected phase, with each hour's win rate available on hover.

#### Scenario: Evening player
- **WHEN** most of the phase's matches were played between 6 PM and 11 PM
- **THEN** the bars for those hours are the tallest in the strip
