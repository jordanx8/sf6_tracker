# Spec Delta

## ADDED Requirements

### Requirement: Session headline with trend
The Session screen SHALL open with a headline showing the current LP or MR (per the user's toggle), the change since the session started, and a small line chart of that value across the session's matches.

#### Scenario: Headline after three matches
- **GIVEN** three ranked matches this session moved MR 1600 -> 1610 -> 1602 -> 1619
- **WHEN** the Session screen is shown
- **THEN** the headline reads 1,619 MR with +19, and the trend line has those values in order

#### Scenario: No matches yet this session
- **WHEN** no matches have been played since the session started
- **THEN** the headline shows the current value with a change of 0 and no trend line

### Requirement: Session set strip
The Session screen SHALL show tonight's sets (consecutive matches against the same opponent) as a strip of markers in time order, plus the set record and set win rate.

#### Scenario: Mixed results
- **GIVEN** this session's sets were won, won, lost, won
- **WHEN** the Session screen is shown
- **THEN** four markers appear in that order and the strip reads 3-1 with 75%

### Requirement: Momentum indicator
The Session screen SHALL show a momentum label from the session's results: "On a roll" (current win streak of 3 or more, or 4+ wins in the last 5), "Tilting" (current losing streak of 3 or more, or 4+ losses in the last 5), "Steady" otherwise, or "Warming up" with fewer than 3 matches. The label SHALL state the evidence behind it.

#### Scenario: Win streak
- **WHEN** the last three session matches were wins
- **THEN** the momentum reads "On a roll" with "3 wins in a row"

#### Scenario: Losing streak
- **WHEN** the last three session matches were losses
- **THEN** the momentum reads "Tilting" with "3 losses in a row"

#### Scenario: Early session
- **WHEN** only two matches have been played this session
- **THEN** the momentum reads "Warming up"

### Requirement: Opponent scouting card
After each synced match, the Session screen SHALL show the latest opponent as a card with their name (subject to the name-visibility toggle), character, LP and MR, the user's all-time record against them, and their most-played characters this phase with current and peak MR.

#### Scenario: Scouting a returning opponent
- **GIVEN** the user is 6-3 all-time against an opponent whose main this phase is INGRID at 1718 MR (peak 1740)
- **WHEN** a match against that opponent syncs
- **THEN** the card shows the record 6 - 3 and INGRID 1718 (peak 1740)

### Requirement: Full monitor statistics remain available
Every statistic of the previous Monitor screen (last-100 and vs-all win rates, recent battle history with streaks, MR ranking, battle-stat averages, Drive and SA gauge usage) SHALL remain on the Session screen, below the headline content.

#### Scenario: Scroll for details
- **WHEN** the user scrolls the Session screen past the headline content
- **THEN** the last-100 win rate, MR ranking, battle-stat averages and gauge usage are shown
