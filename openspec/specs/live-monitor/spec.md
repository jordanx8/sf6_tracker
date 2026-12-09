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

### Requirement: Session headline with trend
The Session screen SHALL open with a headline showing the current LP or MR (per the user's toggle), the change since the session started, the user's peak MR this phase for that character, and a small line chart of that value across the session's matches.

#### Scenario: Headline after three matches
- **GIVEN** three ranked matches this session moved MR 1600 -> 1610 -> 1602 -> 1619
- **WHEN** the Session screen is shown
- **THEN** the headline reads 1,619 MR with +19, and the trend line has those values in order

#### Scenario: No matches yet this session
- **WHEN** no matches have been played since the session started
- **THEN** the headline shows the current value with a change of 0 and no trend line

#### Scenario: Phase peak in the headline
- **GIVEN** Buckler reports a peak of 1,642 MR this phase for the character being played, and the current MR is 1,619
- **WHEN** the Session screen is shown
- **THEN** the headline shows "Peak this phase 1,642" next to the current value

### Requirement: Session set strip
The Session screen SHALL show tonight's sets (consecutive matches against the same opponent) as a strip of markers in time order, plus the set record and set win rate.

#### Scenario: Mixed results
- **GIVEN** this session's sets were won, won, lost, won
- **WHEN** the Session screen is shown
- **THEN** four markers appear in that order and the strip reads 3-1 with 75%

### Requirement: Momentum indicator
The Session screen SHALL show a momentum label from the session's results: "On a roll" (current win streak of 3 or more, or 4+ wins in the last 5), "Tilting" (current losing streak of 3 or more, or 4+ losses in the last 5), "Steady" otherwise, or "Warming up" with fewer than 3 matches. The label SHALL state the evidence behind it.

#### Scenario: Win streak
- **WHEN** the last three session matches were wins
- **THEN** the momentum reads "On a roll" with "3 wins in a row"

#### Scenario: Losing streak
- **WHEN** the last three session matches were losses
- **THEN** the momentum reads "Tilting" with "3 losses in a row"

#### Scenario: Early session
- **WHEN** only two matches have been played this session
- **THEN** the momentum reads "Warming up"

### Requirement: Opponent scouting card
After each synced match, the Session screen SHALL show the latest opponent as a card with their name (subject to the name-visibility toggle), character, LP and MR, the user's all-time record against them, and their most-played characters this phase with current and peak MR.

#### Scenario: Scouting a returning opponent
- **GIVEN** the user is 6-3 all-time against an opponent whose main this phase is INGRID at 1718 MR (peak 1740)
- **WHEN** a match against that opponent syncs
- **THEN** the card shows the record 6 - 3 and INGRID 1718 (peak 1740)

### Requirement: Full monitor statistics remain available
Every statistic of the previous Monitor screen (last-100 and vs-all win rates, recent battle history with streaks, MR ranking, battle-stat averages, Drive and SA gauge usage) SHALL remain on the Session screen, below the headline content.

#### Scenario: Scroll for details
- **WHEN** the user scrolls the Session screen past the headline content
- **THEN** the last-100 win rate, MR ranking, battle-stat averages and gauge usage are shown

### Requirement: Phase peak MR source
The phase peak MR SHALL be Buckler's highest MR for that phase and character when available. Otherwise it SHALL be the highest MR in the user's stored matches for that phase and character, marked as coming from matches. For the current phase, the peak SHALL never be shown below the current MR.

#### Scenario: Buckler has no peak
- **GIVEN** Buckler returns no highest-MR data for the phase, and the user's stored matches this phase peak at 1,630
- **WHEN** the peak is shown
- **THEN** it reads 1,630 with a note that it comes from stored matches

#### Scenario: Current MR above the reported peak
- **GIVEN** Buckler reports a peak of 1,642 and the user's MR has just reached 1,650
- **WHEN** the Session screen updates after the match
- **THEN** the peak reads 1,650
