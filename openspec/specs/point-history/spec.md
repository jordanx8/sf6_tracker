# point-history Specification

## Purpose

Shows how the user's League Points or Master Rating progressed over time for a chosen character and period, with summary statistics, recreating LPP6's Points screen.

## Requirements

### Requirement: Point progression chart
The points screen SHALL chart the user's LP or MR (user-selected point type) for the selected character over the selected phase or date range. It SHALL take the value recorded at each match, in time order. It SHALL use Rank Match matches only, and SHALL NOT offer a Mode filter, since LP and MR only change in ranked play. It SHALL always show one character: its character filter, labeled "Character", SHALL NOT offer All Characters, and with no saved choice it SHALL start on the character of the user's latest ranked match.

#### Scenario: Ranked matches only
- **GIVEN** the selected phase holds Rank Match and Casual Match games
- **WHEN** the user opens Rank Journey
- **THEN** the chart, header and counts come from the Rank Match games only
- **AND** there is no Mode chip among the filters

#### Scenario: One character at a time
- **GIVEN** no character was chosen on Rank Journey before, and the user's latest ranked match was played as AKUMA
- **WHEN** the user opens Rank Journey
- **THEN** the Character chip reads AKUMA and the chart shows AKUMA's climb
- **AND** the Character chip's list has no All Characters entry

#### Scenario: MR chart for a phase
- **WHEN** the user selects AKUMA, Phase 14, and Master Rating
- **THEN** a chart plots the user's MR after each AKUMA match in Phase 14 in chronological order

#### Scenario: No matches in range
- **WHEN** the selection contains no matches
- **THEN** the screen shows an empty state instead of an empty chart

### Requirement: Placeholder values excluded
LP or MR values that represent an unranked or placement state (-1, or 0 for MR before it is earned) SHALL NOT be plotted as real points or counted in statistics. Those matches SHALL still count toward match totals.

#### Scenario: Placement period
- **GIVEN** a character's first matches in a phase have LP -1 before placement completes
- **WHEN** the LP chart is shown
- **THEN** the chart begins at the first real LP value and the minimum is not reported as -1

### Requirement: Summary statistics
The points screen SHALL show the current (latest) value, the change over the selected range, and the minimum, average, and maximum values. The minimum and maximum SHALL each show the date and time they occurred. It SHALL also show the longest win streak and the longest lose streak among the matches in range; a draw ends both.

#### Scenario: Min and max dated
- **WHEN** the chart is shown
- **THEN** Min and Max values are each shown with the date and time of the match where they occurred

#### Scenario: Longest streaks
- **GIVEN** the range holds W W W L L W
- **WHEN** the chart is shown
- **THEN** the header shows a longest win streak of 3 and a longest lose streak of 2

### Requirement: Battle count and win rate header
The points screen SHALL show the battle count and win rate for the selected character and range.

#### Scenario: Header for selection
- **WHEN** the user selects ARJUN and Phase 13
- **THEN** the header reads "ARJUN vs All characters" with the battle count and win rate for those matches

### Requirement: Count by opponent character
The points screen SHALL list match counts (and win rates) by opponent character for the same selection. The list SHALL start with the most-played opponents first, and the user SHALL be able to sort it by any column; clicking the sorted column again SHALL reverse the order. Opponents with no win rate SHALL stay at the end.

#### Scenario: Count table
- **WHEN** the user opens Rank Journey
- **THEN** each opponent character faced in the selection is listed with its match count, wins, losses and win rate, most matches first

#### Scenario: Sort by a column
- **WHEN** the user clicks the Win Rate header
- **THEN** the opponents are listed from highest to lowest win rate
- **AND** clicking Win Rate again lists them from lowest to highest

### Requirement: Chart interaction
Hovering a point on the chart SHALL show that match's date, time, value, result, and opponent character.

#### Scenario: Hover tooltip
- **WHEN** the user hovers over a point on the chart
- **THEN** a tooltip shows that match's date and time, point value, win/lose result, and opponent character

### Requirement: League bands
When showing League Points, the Rank journey chart SHALL draw the league tiers the line passes through as labeled horizontal background bands. When showing Master Rating, it SHALL draw 100-MR bands. A band's label SHALL sit at the top left of the visible part of its band, below the row of streak labels; it SHALL be left out when the visible band is too thin to hold it or when it would overlap the best or low label.

#### Scenario: Band labels in a crowded corner
- **GIVEN** the top of the MR chart shows only a sliver of the 2300 MR band above the 2200 MR band, and a streak starts at the first match
- **WHEN** the chart is shown
- **THEN** the "2200 MR" label is shown below the streak label, the "2300 MR" label is left out, and no labels overlap

#### Scenario: Line crossing a tier boundary
- **GIVEN** ARJUN's Phase 13 LP ranged from 18,920 to 19,448
- **WHEN** the Rank journey chart shows LP for ARJUN in Phase 13
- **THEN** two bands are drawn, labeled Platinum 5 (below 19,000) and Diamond 1 (19,000 and above)

### Requirement: Best and low markers
The Rank journey chart SHALL mark the highest and lowest real values in the range, each labeled with its value, at the match where it occurred.

#### Scenario: Markers placed
- **WHEN** the chart shows ARJUN's Phase 13 LP
- **THEN** a marker labeled 19,448 sits at the 10/20 2:32 PM match and one labeled 18,920 at the 10/20 12:22 PM match

### Requirement: Win streaks highlighted
The Rank Journey chart SHALL shade the stretches of the line covering win streaks of 4 or more consecutive wins. Each streak's length SHALL be labeled on its shading when there is room. Labels SHALL never overlap one another or the best and low markers' labels, and SHALL stay inside the chart. Hovering a match inside a streak SHALL show that streak's length.

#### Scenario: Five-win streak
- **WHEN** the selected range contains 5 consecutive wins and no other label is nearby
- **THEN** the part of the line spanning those matches is shaded and labeled "5-win streak"

#### Scenario: No long streaks
- **WHEN** no streak in the range reaches 4 wins
- **THEN** no shading is drawn

#### Scenario: Crowded streaks
- **GIVEN** the range holds hundreds of matches with a 12-win streak and several 4-win streaks close to it
- **WHEN** the chart is shown
- **THEN** every streak is shaded
- **AND** the "12-win streak" label is shown and no two labels overlap
- **AND** a 4-win streak whose label would overlap another label shows no label

#### Scenario: Streak ends at the best value
- **GIVEN** a 4-win streak ends at the highest value in the range
- **WHEN** the chart is shown
- **THEN** the best marker's label is shown and the streak's label is left out if it would overlap it

#### Scenario: Streak at the edge of the chart
- **WHEN** a streak ends at the last match in the range
- **THEN** its label is aligned to the chart's right edge and is not cut off

#### Scenario: Length on hover
- **GIVEN** a streak is shaded without a label
- **WHEN** the user hovers a match inside that streak
- **THEN** the tooltip shows the streak's length, for example "4-win streak"
