## MODIFIED Requirements

### Requirement: Navigation shell
The app SHALL present a left navigation rail with entries for Session, Matchups, Rank Journey, Calendar, and Friends. Each screen SHALL show its filters as a compact row of chips under the screen title instead of a side panel. The app SHALL use the Versus theme in the variant the user chose, and SHALL show the app icon at the top of the rail.

#### Scenario: Switch screens
- **WHEN** the user clicks the Matchups icon
- **THEN** the Matchups screen and its filter chips are shown, and the Session screen's live data continues updating in the background

#### Scenario: Change a filter from a chip
- **WHEN** the user clicks the phase chip on a screen and picks Phase 13
- **THEN** the chip reads "Phase 13" and the screen's figures update to Phase 13

#### Scenario: App icon in the rail
- **WHEN** any screen is open
- **THEN** the app icon is shown at the top of the rail, above the Session entry

#### Scenario: Open Friends from the rail
- **WHEN** the user clicks the Friends icon
- **THEN** the Friends screen is shown, and the Session screen's live data continues updating in the background

#### Scenario: Rank Journey title
- **WHEN** the user opens the Rank Journey screen
- **THEN** its title and its rail entry both read "Rank Journey", with a capital J
