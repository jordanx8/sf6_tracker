# point-history Specification

## Purpose

Shows how the user's League Points or Master Rating progressed over time for a chosen character and period, with summary statistics, recreating LPP6's Points screen.

## Requirements

### Requirement: Point progression chart
The points screen SHALL chart the user's LP or MR (user-selected point type) for the selected character over the selected phase or date range. It SHALL take the value recorded at each match, in time order.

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
The points screen SHALL show the current (latest) value, the change over the selected range, and the minimum, average, and maximum values. The minimum and maximum SHALL each show the date and time they occurred.

#### Scenario: Min and max dated
- **WHEN** the chart is shown
- **THEN** Min and Max values are each shown with the date and time of the match where they occurred

### Requirement: Battle count and win rate header
The points screen SHALL show the battle count and win rate for the selected character and range.

#### Scenario: Header for selection
- **WHEN** the user selects ARJUN and Phase 13
- **THEN** the header reads "ARJUN vs All characters" with the battle count and win rate for those matches

### Requirement: Count by opponent character
The points screen SHALL provide a tab listing match counts (and win rates) by opponent character for the same selection.

#### Scenario: Count tab
- **WHEN** the user opens "Count by character"
- **THEN** each opponent character faced in the selection is listed with its match count and win rate

### Requirement: Chart interaction
Hovering a point on the chart SHALL show that match's date, time, value, result, and opponent character.

#### Scenario: Hover tooltip
- **WHEN** the user hovers over a point on the chart
- **THEN** a tooltip shows that match's date and time, point value, win/lose result, and opponent character
