# battle-analytics Specification

## Purpose

Lets the user explore their full match history, including imported LPP6 data, through a filterable battle log and win-rate breakdowns, recreating LPP6's Analytics screen.

## Requirements

### Requirement: Shared analytics filters
The analytics screen SHALL provide filters for my character (or all), opponent character(s) (or all), phase or custom date range, battle type, and opponent input type (Classic, Modern, or both). All analytics views SHALL apply the same active filters.

#### Scenario: Filter by phase and battle type
- **WHEN** the user selects Phase 13 and Rank Match
- **THEN** every view shows only Rank matches whose dates fall within Phase 13

#### Scenario: Filter by opponent input type
- **WHEN** the user checks Modern only
- **THEN** only matches where the opponent used Modern controls are included

### Requirement: Filter summary header
The analytics screen SHALL show a title describing the character selection (e.g. "AKUMA vs All characters"), chips for the active phase and battle type, and the total battle count and overall win rate for the filtered matches.

#### Scenario: Header reflects filters
- **WHEN** filters select all characters against all characters in Phase 13 Rank Match
- **THEN** the header reads "All characters vs All characters" and shows the filtered battle count and win percentage

### Requirement: Battle log table
The battle log SHALL list filtered matches newest first, with these columns: date and time, result (win/lose/draw), opponent name, opponent character, opponent control type, opponent LP, opponent MR, and the user's LP and MR at that match. It SHALL support pagination with a selectable page size and text search on opponent name.

#### Scenario: Search by opponent name
- **WHEN** the user types "Lily" in the search box
- **THEN** only matches against opponents whose name contains "Lily" (case-insensitive) are listed

#### Scenario: Draws shown
- **WHEN** a filtered match ended in a draw
- **THEN** its result is shown as DRAW and it is counted neither as a win nor as a loss

### Requirement: Aggregation modes
The battle log SHALL support three views: individual matches, consecutive matches against the same opponent aggregated into sets, and matches aggregated by opponent. The aggregated views SHALL show total battles, wins, and losses per row, plus an overall set count and set win rate.

#### Scenario: Consecutive matches become a set
- **GIVEN** the user played the same opponent three times in a row, winning one and losing two, with no other opponent in between
- **WHEN** "Aggregate consecutive matches" is selected
- **THEN** those three matches appear as one LOSE row with 3 total battles, 1 win, and 2 losses

#### Scenario: Aggregate by opponent
- **WHEN** "Aggregate by opponent" is selected
- **THEN** each opponent appears once with their total battles, wins, and losses against the user across the filtered range

### Requirement: Win rate by opponent character
The analytics screen SHALL provide a view of win rate, wins, losses, and match count for each opponent character over the filtered matches.

#### Scenario: Per-character win rates
- **WHEN** the user opens the Win Rate view
- **THEN** each opponent character with at least one filtered match is listed with its match count and win rate

### Requirement: Win rate by league
The analytics screen SHALL provide a view of win rate and match count grouped by the opponent's league rank at the time of the match.

#### Scenario: League breakdown
- **WHEN** the user opens the League view
- **THEN** filtered matches are grouped by opponent league with match counts and win rates

### Requirement: Win rate trend
The analytics screen SHALL provide a chart of win rate over time for the filtered matches, bucketed by day.

#### Scenario: Trend chart
- **WHEN** the user opens the Win Rate Trend view
- **THEN** a chart plots the win rate for each day that has filtered matches

### Requirement: Win rate by time of day
The analytics screen SHALL provide a view of match count and win rate grouped by the local hour of day the match was played.

#### Scenario: Time breakdown
- **WHEN** the user opens the Time view
- **THEN** match counts and win rates are shown for each hour of the day that has filtered matches

### Requirement: Detailed win rate
The analytics screen SHALL provide a detailed view that breaks the filtered matches down by my character against each opponent character, and by opponent control type, with match counts and win rates.

#### Scenario: Matchup grid
- **WHEN** "All characters" is selected for both sides and the Detailed view is opened
- **THEN** a table shows each played my-character and opponent-character pairing with its match count and win rate

### Requirement: Opponent drill-down
Selecting an opponent's name anywhere in analytics SHALL show the user's full head-to-head history against that opponent.

#### Scenario: Click opponent name
- **WHEN** the user clicks an opponent name in the battle log
- **THEN** the battle log is filtered to matches against that opponent and their overall record is shown

### Requirement: Filters persist between runs
The analytics screen SHALL restore the last used filters and view when the app is reopened.

#### Scenario: Reopen app
- **GIVEN** the user last viewed Phase 13 Rank Match with sets aggregation
- **WHEN** they relaunch the app and open Analytics
- **THEN** the same filters and aggregation mode are active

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

### Requirement: Random pick marker
In the battle log, a match where the opponent picked Random SHALL show the character they actually played, followed by a symbol marking the Random pick. Hovering the symbol SHALL say that the opponent picked Random.

#### Scenario: Opponent picked Random
- **GIVEN** the opponent picked Random and fought as KEN
- **WHEN** the match is listed in the battle log
- **THEN** its character column shows KEN with the Random symbol
- **AND** hovering the symbol shows "Picked Random"

#### Scenario: Normal pick
- **WHEN** the opponent picked KEN directly
- **THEN** the character column shows KEN with no symbol
