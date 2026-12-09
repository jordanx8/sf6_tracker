# ui-theme Specification

## Purpose

Defines the app-wide Midnight visual language: the color roles every screen and chart uses, how numbers are typeset, and the readability rules that keep results legible without relying on color alone.

## Requirements

### Requirement: Versus color roles
The app SHALL use the Versus theme for every screen and chart, in a Night variant (near-black surfaces) and a Day variant (light surfaces), with fixed color roles in each: page and card surfaces, text tiers, a you/win/primary accent (blue), an opponent/loss color (red), a gain/live color (green), a draw color, a highlight color and a warning color. Screens and charts SHALL use these roles rather than their own colors.

#### Scenario: Wins and losses look the same everywhere
- **WHEN** a win and a loss are shown on any screen or chart
- **THEN** wins use the win color and losses use the loss color on every screen

#### Scenario: Positive change
- **WHEN** a value increased over the selected period (for example, MR +19)
- **THEN** the change is shown in the gain color with a leading plus sign

#### Scenario: Same roles in day mode
- **WHEN** the Day variant is active
- **THEN** every screen and chart uses the Day values of the same roles, and no surface keeps a Night color

### Requirement: Results never conveyed by color alone
Every place that shows a win, loss or draw by color SHALL also show it another way: a label, a number or a distinct shape.

#### Scenario: Set strip
- **WHEN** tonight's sets are shown as a strip of markers
- **THEN** won and lost sets differ in shape as well as color, and each marker has an accessible label naming the result

#### Scenario: Heat grid cell
- **WHEN** a matchup cell is colored by win rate
- **THEN** the cell also prints the win rate as a number

### Requirement: Readable contrast
Text SHALL have a contrast ratio of at least 4.5:1 against the surface it sits on, and chart lines and markers at least 3:1 against their background, in both the Night and Day variants.

#### Scenario: Muted text on cards
- **WHEN** secondary or muted text is drawn on a card surface
- **THEN** its contrast ratio against that surface is at least 4.5:1

#### Scenario: Day mode heat grid
- **WHEN** the matchup heat grid is shown in the Day variant
- **THEN** every cell's printed win rate has at least 4.5:1 contrast against the cell

### Requirement: Stable numeric figures
Live-updating numbers (LP, MR, records, percentages, ranks) SHALL use fixed-width digits, so a value changing does not shift the layout around it.

#### Scenario: MR updates after a match
- **WHEN** MR changes from 1,599 to 1,619 while the Session screen is open
- **THEN** the surrounding labels and panels do not move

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

### Requirement: Theme choice
The user SHALL be able to choose the theme in Settings: Match Windows, Night or Day. Match Windows SHALL be the default and SHALL follow the Windows light/dark app setting, switching while the app is open. The choice SHALL apply immediately, without restarting.

#### Scenario: Default on a light desktop
- **GIVEN** a fresh install and Windows set to light app mode
- **WHEN** the app opens
- **THEN** it uses the Day variant

#### Scenario: Windows switches to dark
- **GIVEN** the theme is Match Windows and the app is open in Day
- **WHEN** the user switches Windows to dark app mode
- **THEN** the app changes to Night without a restart

#### Scenario: Fixed choice
- **GIVEN** the user chose Night
- **WHEN** Windows is in light app mode
- **THEN** the app stays in Night
