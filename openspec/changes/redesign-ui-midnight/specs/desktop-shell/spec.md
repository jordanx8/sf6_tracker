# Spec Delta

## MODIFIED Requirements

### Requirement: Navigation shell
The app SHALL present a left navigation rail with entries for Session, Matchups, Rank journey, and Calendar. Each screen SHALL show its filters as a compact row of chips under the screen title instead of a side panel. The app SHALL use the Midnight theme.

#### Scenario: Switch screens
- **WHEN** the user clicks the Matchups icon
- **THEN** the Matchups screen and its filter chips are shown, and the Session screen's live data continues updating in the background

#### Scenario: Change a filter from a chip
- **WHEN** the user clicks the phase chip on a screen and picks Phase 13
- **THEN** the chip reads "Phase 13" and the screen's figures update to Phase 13

## ADDED Requirements

### Requirement: Saved screen survives the rename
A last-opened screen saved under an old name (Monitor, Analytics, Points, Season History) SHALL open the corresponding new screen (Session, Matchups, Rank journey, Calendar).

#### Scenario: Upgrade from the previous layout
- **GIVEN** the app last closed on the Analytics screen before the redesign
- **WHEN** the redesigned app is launched
- **THEN** it opens on the Matchups screen with the previously saved filters applied
