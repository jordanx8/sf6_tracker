# Spec Delta

## ADDED Requirements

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
