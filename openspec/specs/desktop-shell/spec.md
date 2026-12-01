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
The app SHALL present a left navigation rail with entries for Monitor, Analytics, Points, and Season History, and a collapsible side panel holding the current screen's controls. It SHALL use a dark theme.

#### Scenario: Switch screens
- **WHEN** the user clicks the Analytics icon
- **THEN** the Analytics screen and its filter panel are shown, and the Monitor's live data continues updating in the background

### Requirement: Status bar
The app SHALL show a status line with the latest sync activity and its time (for example, "Finish fetch" with a timestamp), and SHALL show errors there.

#### Scenario: Sync completes
- **WHEN** a sync cycle finishes
- **THEN** the status line shows the completion and its time

### Requirement: Window state and preferences persist
The app SHALL remember window size and position and user preferences between runs. Preferences include the LP/MR toggle, opponent-name visibility, sync interval, and the last used filters per screen.

#### Scenario: Restore window
- **GIVEN** the user resized and moved the window, then closed the app
- **WHEN** the app is relaunched
- **THEN** the window opens at the same size and position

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
