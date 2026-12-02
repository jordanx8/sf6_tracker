# Spec Delta

## MODIFIED Requirements

### Requirement: Navigation shell
The app SHALL present a left navigation rail with entries for Session, Matchups, Rank journey, and Calendar. Each screen SHALL show its filters as a compact row of chips under the screen title instead of a side panel. The app SHALL use the Versus theme in the variant the user chose, and SHALL show the app icon at the top of the rail.

#### Scenario: Switch screens
- **WHEN** the user clicks the Matchups icon
- **THEN** the Matchups screen and its filter chips are shown, and the Session screen's live data continues updating in the background

#### Scenario: Change a filter from a chip
- **WHEN** the user clicks the phase chip on a screen and picks Phase 13
- **THEN** the chip reads "Phase 13" and the screen's figures update to Phase 13

#### Scenario: App icon in the rail
- **WHEN** any screen is open
- **THEN** the app icon is shown at the top of the rail, above the Session entry

### Requirement: Window state and preferences persist
The app SHALL remember window size and position and user preferences between runs. Preferences include the LP/MR toggle, opponent-name visibility, sync interval, theme, and the last used filters per screen.

#### Scenario: Restore window
- **GIVEN** the user resized and moved the window, then closed the app
- **WHEN** the app is relaunched
- **THEN** the window opens at the same size and position

#### Scenario: Theme remembered
- **GIVEN** the user chose Day in Settings, then closed the app
- **WHEN** the app is relaunched
- **THEN** it opens in Day
