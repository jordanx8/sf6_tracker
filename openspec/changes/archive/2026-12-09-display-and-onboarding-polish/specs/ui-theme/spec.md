# Spec Delta

## MODIFIED Requirements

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

### Requirement: Readable contrast
Text SHALL have a contrast ratio of at least 4.5:1 against the surface it sits on, and chart lines and markers at least 3:1 against their background, in both the Night and Day variants.

#### Scenario: Muted text on cards
- **WHEN** secondary or muted text is drawn on a card surface
- **THEN** its contrast ratio against that surface is at least 4.5:1

#### Scenario: Day mode heat grid
- **WHEN** the matchup heat grid is shown in the Day variant
- **THEN** every cell's printed win rate has at least 4.5:1 contrast against the cell

## ADDED Requirements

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
