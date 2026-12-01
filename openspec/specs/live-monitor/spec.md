# live-monitor Specification

## Purpose

Gives the user a real-time dashboard while playing: their current points and session progress, recent performance, and a lookup of the opponent they just faced, recreating LPP6's Monitor screen.

## Requirements

### Requirement: Session start and stats window
The monitor SHALL compute session statistics from a session start time, defaulting to when the app was launched. The user SHALL be able to reset or set the start time.

#### Scenario: Reset session
- **WHEN** the user sets the session start time to now
- **THEN** the session win rate shows 0 wins, 0 losses, and 0 matches until a new match is synced

### Requirement: Current points and session delta
The monitor SHALL show the user's current LP or MR (user-toggleable) for their most recently played character, and the change since the session start, signed and colored for gain or loss.

#### Scenario: MR gained this session
- **GIVEN** the user's MR was 1600 at session start and is 1619 now
- **WHEN** MR display is selected
- **THEN** the monitor shows "1,619 MR" with a positive delta "+19"

#### Scenario: Toggle to LP
- **WHEN** the user switches the toggle from MR to LP
- **THEN** current LP and the LP delta since session start are shown instead

### Requirement: Win-rate panels
The monitor SHALL show win counts, loss counts, match counts, and win-rate gauges for: matches since session start (current battle type), the current character's last 100 matches, the current character against the latest opponent's character in the current phase, and the current character against all characters in the current phase.

#### Scenario: Matchup panel follows latest opponent
- **GIVEN** the user is playing AKUMA and the latest opponent played JP
- **WHEN** a new match is synced
- **THEN** the matchup panel is titled "AKUMA vs JP" and shows the current-phase record for that matchup

### Requirement: Current opponent lookup
After each synced match, the monitor SHALL show the latest opponent's fighter name, character, LP, MR, and their match counts by battle type.

#### Scenario: Opponent shown after match
- **WHEN** a match against "Opponent_A" playing KEN is synced
- **THEN** the opponent panel shows "Opponent_A", KEN, their LP and MR, and their ranked/hub/room match-count breakdown

#### Scenario: Opponent profile unavailable
- **WHEN** the opponent's profile cannot be fetched
- **THEN** the panel shows the name, character, LP, and MR recorded in the match itself and marks the rest as unavailable

### Requirement: Head-to-head record
The monitor SHALL show the user's all-time win/loss record against the current opponent, computed from the full local history including imported LPP6 matches.

#### Scenario: Record includes imported history
- **GIVEN** the user beat this opponent 5 times and lost 3 times in imported LPP6 data
- **WHEN** they beat the opponent again and the match syncs
- **THEN** the record shows 6 to 3

### Requirement: Opponent character usage by phase
The monitor SHALL show the opponent's character usage for the current and previous phase: for each character, current MR and peak MR, total battles, and win rate, ordered by battles played, with the list expandable.

#### Scenario: Two phases shown
- **WHEN** the opponent's profile has data for the current and previous phases
- **THEN** two tables are shown, labeled with their phase numbers

### Requirement: Recent battle history and streaks
The monitor SHALL list the most recent matches of the selected battle type, newest first. Each entry shows win/lose/draw, the score in rounds, and the opponent name. The panel SHALL also show the maximum win streak and maximum lose streak within the session.

#### Scenario: Recent list updates
- **WHEN** a new match is synced
- **THEN** it appears at the top of the battle history list without a manual refresh

### Requirement: Master Rating ranking
The monitor SHALL show the user's current Master Rating ranking for their character within their home region, for their character globally, and across all characters, each with the total ranked population where Buckler provides it.

#### Scenario: Ranking displayed
- **WHEN** ranking data is available for the user's current character
- **THEN** the three rank positions are shown with their population totals

### Requirement: Recent battle-stat averages
The monitor SHALL show the user's averages over their last 100 matches as reported by Buckler. These include time spent cornering and cornered, throw escape rate, drive parry and just-parry statistics, and drive impact counters, plus breakdowns of Drive Gauge usage and SA Gauge usage.

#### Scenario: Gauge usage shown
- **WHEN** the user's profile is synced
- **THEN** Drive Gauge usage is broken into parry, impact, arts, rush from parry, rush from cancel, reversal, and other, and SA Gauge usage into SA1, SA2, SA3, and CA

### Requirement: Opponent name visibility toggle
The monitor SHALL provide a toggle that hides opponent fighter names on the monitor screen, such as for streaming privacy.

#### Scenario: Names hidden
- **WHEN** the user turns off "Opponent Name"
- **THEN** opponent names on the monitor are masked while all statistics remain visible

### Requirement: Live updates without refresh
The monitor SHALL update automatically when a sync cycle stores new data, without user interaction.

#### Scenario: Automatic refresh
- **WHEN** a background sync stores a new match while the monitor is open
- **THEN** all monitor panels reflect the new match within a few seconds
