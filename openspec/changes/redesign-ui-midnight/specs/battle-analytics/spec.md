# Spec Delta

## ADDED Requirements

### Requirement: Matchup heat grid
The Matchups screen SHALL open with a grid whose rows are the user's characters and whose columns are opponent characters, limited to characters with matches in the filtered range and ordered by match count. Each cell SHALL show the win rate as a number and be colored by it (toward the loss color below 50%, toward the win color above), with fainter color for fewer matches. Cells with no matches SHALL be marked as empty.

#### Scenario: Grid for a phase
- **GIVEN** in Phase 13 the user's AKUMA went 2-1 against JP
- **WHEN** the Matchups screen is filtered to Phase 13
- **THEN** the AKUMA/JP cell shows 67 colored toward the win color

#### Scenario: Unplayed pairing
- **WHEN** the user's ARJUN never faced KEN in the filtered range
- **THEN** the ARJUN/KEN cell is marked empty and shows no percentage

#### Scenario: Few games look faint
- **WHEN** two cells show the same win rate from 1 match and from 30 matches
- **THEN** the 1-match cell is visibly fainter than the 30-match cell

### Requirement: Matchup drill-down
Selecting a heat-grid cell SHALL show that matchup's record, win rate, set record, and its most recent matches, and SHALL narrow the battle log to that matchup until the selection is cleared.

#### Scenario: Select a cell
- **WHEN** the user clicks the AKUMA/JP cell
- **THEN** a detail card reads "AKUMA vs JP" with 66.7% and 2-1, the battle log lists only AKUMA vs JP matches, and clearing the selection restores the full log
