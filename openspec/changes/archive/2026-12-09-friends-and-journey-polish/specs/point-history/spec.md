## MODIFIED Requirements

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
