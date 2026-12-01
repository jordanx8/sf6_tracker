# app-icon Specification

## Purpose

Gives the app a recognizable icon of its own and defines every place it appears, from the executable to the navigation rail.

## Requirements

### Requirement: Win-rate ring icon
The app icon SHALL be a ring on a charcoal rounded tile: a blue arc for wins drawn over a red remainder for losses, using the theme's you and opponent colors. The icon SHALL be produced from one source drawing.

#### Scenario: Icon artwork
- **WHEN** the icon is viewed at any size
- **THEN** it shows a charcoal rounded tile with a ring whose blue arc starts at 12 o'clock and covers part of the ring, with the rest red

### Requirement: Icon legible at small sizes
The icon SHALL be provided at sizes from 16 px to 256 px, and each size SHALL be drawn at that size rather than shrunk from a larger image.

#### Scenario: Taskbar and title bar sizes
- **WHEN** Windows shows the icon at 16 px or 24 px
- **THEN** the ring and both of its colors are distinguishable

### Requirement: Icon placements
The icon SHALL appear on the executable file, on the app window's title bar and taskbar button in the packaged app, as the page icon of the development build, and at the top of the left navigation rail.

#### Scenario: Packaged app
- **WHEN** the user opens the release folder and launches the app
- **THEN** the exe file, the window title bar and the taskbar button all show the ring icon

#### Scenario: Navigation rail
- **WHEN** any screen is open
- **THEN** the ring icon is shown at the top of the left rail, above the screen entries, with the accessible name "SF6 Tracker"
