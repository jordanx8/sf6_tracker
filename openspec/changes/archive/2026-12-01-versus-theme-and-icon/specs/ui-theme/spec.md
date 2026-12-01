# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Midnight color roles`
- TO: `### Requirement: Versus color roles`

## MODIFIED Requirements

### Requirement: Versus color roles
The app SHALL use one near-black theme for every screen and chart, with fixed color roles: page and card surfaces, text tiers, a you/win/primary accent (electric blue), an opponent/loss color (red), a gain/live color (green), a draw color, a highlight color and a warning color. Screens and charts SHALL use these roles rather than their own colors.

#### Scenario: Wins and losses look the same everywhere
- **WHEN** a win and a loss are shown on any screen or chart
- **THEN** wins use the win color and losses use the loss color on every screen

#### Scenario: Positive change
- **WHEN** a value increased over the selected period (for example, MR +19)
- **THEN** the change is shown in the gain color with a leading plus sign

## ADDED Requirements

### Requirement: Blue is you, red is them
Wherever the app contrasts the user with an opponent, the user's side SHALL use the you color and the opponent's side SHALL use the opponent color.

#### Scenario: Opponent names
- **WHEN** an opponent's name is shown in the battle history or the opponent lookup
- **THEN** the name uses the opponent color

#### Scenario: Overall record
- **WHEN** the overall record against an opponent is shown
- **THEN** the user's wins use the you color and the opponent's wins use the opponent color, each with its number

#### Scenario: Opponent scouting card
- **WHEN** the opponent scouting card is shown during a match
- **THEN** the card is outlined in the opponent color

#### Scenario: Matchup heat grid
- **WHEN** matchup cells are colored by win rate
- **THEN** favorable matchups lean toward the you color and unfavorable ones toward the opponent color, and every cell still prints its win rate
