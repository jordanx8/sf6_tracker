# Spec Delta

## ADDED Requirements

### Requirement: League bands
When showing League Points, the Rank journey chart SHALL draw the league tiers the line passes through as labeled horizontal background bands. When showing Master Rating, it SHALL draw 100-MR bands.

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
The Rank journey chart SHALL shade the stretches of the line covering win streaks of 4 or more consecutive wins, with the streak length labeled.

#### Scenario: Five-win streak
- **WHEN** the selected range contains 5 consecutive wins
- **THEN** the part of the line spanning those matches is shaded and labeled "5-win streak"

#### Scenario: No long streaks
- **WHEN** no streak in the range reaches 4 wins
- **THEN** no shading is drawn
