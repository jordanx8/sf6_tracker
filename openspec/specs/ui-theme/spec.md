# ui-theme Specification

## Purpose

Defines the app-wide Midnight visual language: the color roles every screen and chart uses, how numbers are typeset, and the readability rules that keep results legible without relying on color alone.

## Requirements

### Requirement: Midnight color roles
The app SHALL use one dark navy theme for every screen and chart, with fixed color roles: page and card surfaces, text tiers, a win/primary accent, a loss color, a gain/live color, a draw color and a warning color. Screens and charts SHALL use these roles rather than their own colors.

#### Scenario: Wins and losses look the same everywhere
- **WHEN** a win and a loss are shown on any screen or chart
- **THEN** wins use the win color and losses use the loss color on every screen

#### Scenario: Positive change
- **WHEN** a value increased over the selected period (for example, MR +19)
- **THEN** the change is shown in the gain color with a leading plus sign

### Requirement: Results never conveyed by color alone
Every place that shows a win, loss or draw by color SHALL also show it another way: a label, a number or a distinct shape.

#### Scenario: Set strip
- **WHEN** tonight's sets are shown as a strip of markers
- **THEN** won and lost sets differ in shape as well as color, and each marker has an accessible label naming the result

#### Scenario: Heat grid cell
- **WHEN** a matchup cell is colored by win rate
- **THEN** the cell also prints the win rate as a number

### Requirement: Readable contrast
Text SHALL have a contrast ratio of at least 4.5:1 against the surface it sits on, and chart lines and markers at least 3:1 against their background.

#### Scenario: Muted text on cards
- **WHEN** secondary or muted text is drawn on a card surface
- **THEN** its contrast ratio against that surface is at least 4.5:1

### Requirement: Stable numeric figures
Live-updating numbers (LP, MR, records, percentages, ranks) SHALL use fixed-width digits, so a value changing does not shift the layout around it.

#### Scenario: MR updates after a match
- **WHEN** MR changes from 1,599 to 1,619 while the Session screen is open
- **THEN** the surrounding labels and panels do not move
