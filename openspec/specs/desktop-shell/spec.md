# desktop-shell Specification

## Purpose

Packages the tracker as a single Windows desktop application the user launches directly, and provides the shared navigation, status reporting, and persisted preferences used by every screen.

## Requirements

### Requirement: Single launchable desktop app
The app SHALL start from a single executable or shortcut and open in its own native window. It SHALL NOT require the user to start a server, open a browser, or install Python or Node.

#### Scenario: Launch
- **WHEN** the user double-clicks the app
- **THEN** a native window opens showing the Monitor screen, with no console or browser window appearing

#### Scenario: Close
- **WHEN** the user closes the window
- **THEN** all app processes, including background sync, exit

### Requirement: Single instance
Only one instance of the app SHALL run at a time. Launching it again SHALL bring the existing window to the front.

#### Scenario: Second launch
- **GIVEN** the app is already running
- **WHEN** the user launches it again
- **THEN** no second instance starts and the existing window is focused

### Requirement: Navigation shell
The app SHALL present a left navigation rail with entries for Session, Matchups, Rank Journey, Calendar, and Friends. Each screen SHALL show its filters as a compact row of chips under the screen title instead of a side panel. The app SHALL use the Versus theme in the variant the user chose, and SHALL show the app icon at the top of the rail.

#### Scenario: Switch screens
- **WHEN** the user clicks the Matchups icon
- **THEN** the Matchups screen and its filter chips are shown, and the Session screen's live data continues updating in the background

#### Scenario: Change a filter from a chip
- **WHEN** the user clicks the phase chip on a screen and picks Phase 13
- **THEN** the chip reads "Phase 13" and the screen's figures update to Phase 13

#### Scenario: App icon in the rail
- **WHEN** any screen is open
- **THEN** the app icon is shown at the top of the rail, above the Session entry

#### Scenario: Open Friends from the rail
- **WHEN** the user clicks the Friends icon
- **THEN** the Friends screen is shown, and the Session screen's live data continues updating in the background

#### Scenario: Rank Journey title
- **WHEN** the user opens the Rank Journey screen
- **THEN** its title and its rail entry both read "Rank Journey", with a capital J

### Requirement: Status bar
The app SHALL show a status line with the latest sync activity and its time (for example, "Finish fetch" with a timestamp), and SHALL show errors there.

#### Scenario: Sync completes
- **WHEN** a sync cycle finishes
- **THEN** the status line shows the completion and its time

### Requirement: Window state and preferences persist
The app SHALL remember window size and position and user preferences between runs. Preferences include the LP/MR toggle, opponent-name visibility, sync interval, theme, and the last used filters per screen.

#### Scenario: Restore window
- **GIVEN** the user resized and moved the window, then closed the app
- **WHEN** the app is relaunched
- **THEN** the window opens at the same size and position

#### Scenario: Theme remembered
- **GIVEN** the user chose Day in Settings, then closed the app
- **WHEN** the app is relaunched
- **THEN** it opens in Day

### Requirement: User data location
The app SHALL keep all user data (match store, backups, login session, settings, logs) in a per-user application data directory, separate from the installed program files. Updating or reinstalling the app MUST NOT delete it.

#### Scenario: Reinstall preserves data
- **WHEN** the user replaces the app's program folder with a newer build
- **THEN** all previously stored matches and settings are present on next launch

### Requirement: Manual refresh
The app SHALL provide a control to run a sync cycle immediately.

#### Scenario: Refresh now
- **WHEN** the user clicks the refresh control while logged in
- **THEN** a sync cycle starts immediately and the status line reflects it

### Requirement: Diagnostic logging
The app SHALL write rotating log files of sync activity and errors to its data directory. Logs MUST NOT include passwords or session cookie values.

#### Scenario: Error logged
- **WHEN** a sync request fails
- **THEN** the log records the time, the endpoint (without credentials), and the error

### Requirement: Saved screen survives the rename
A last-opened screen saved under an old name (Monitor, Analytics, Points, Season History) SHALL open the corresponding new screen (Session, Matchups, Rank journey, Calendar).

#### Scenario: Upgrade from the previous layout
- **GIVEN** the app last closed on the Analytics screen before the redesign
- **WHEN** the redesigned app is launched
- **THEN** it opens on the Matchups screen with the previously saved filters applied
