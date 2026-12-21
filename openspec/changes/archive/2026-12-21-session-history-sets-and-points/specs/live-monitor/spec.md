## MODIFIED Requirements

### Requirement: Recent battle history and streaks
The monitor SHALL list the most recent matches of the selected battle type, newest first. Each entry shows win/lose/draw, the running set score against that opponent, and the opponent name, with the round score as hover text. A set is a run of consecutive matches against the same opponent, counted from its first match even when that match is not shown; draws count for neither side. The panel SHALL also show the maximum win and lose streaks within the session.

#### Scenario: Recent list updates
- **WHEN** a new match is synced
- **THEN** it appears at the top of the battle history list without a manual refresh

#### Scenario: Running set score
- **GIVEN** the user lost, then won, then won three consecutive matches against DaneBR
- **WHEN** the battle history is shown
- **THEN** those entries read, oldest to newest, LOSE 0-1, WIN 1-1, WIN 2-1

#### Scenario: Set cut off by the list
- **GIVEN** a set against Karsa of four matches, all won, of which only the newest two are among the entries shown
- **WHEN** the battle history is shown
- **THEN** those two entries read 3-0 and 4-0

#### Scenario: Round score on hover
- **WHEN** the user hovers an entry for a match won 2 rounds to 1
- **THEN** the hover text shows the match's date and time and "rounds 2-1"

### Requirement: Session headline with trend
The Session screen SHALL open with a headline showing the current LP or MR (per the user's toggle), the change since the session started, the user's peak MR this phase for that character, and a small line chart of that value across the session's matches. The headline SHALL also show the session's record for the selected battle type: wins-losses at a size that reads at a glance, with the match count and win rate under it.

#### Scenario: Headline after three matches
- **GIVEN** three ranked matches this session moved MR 1600 -> 1610 -> 1602 -> 1619
- **WHEN** the Session screen is shown
- **THEN** the headline reads 1,619 MR with +19, and the trend line has those values in order

#### Scenario: No matches yet this session
- **WHEN** no matches have been played since the session started
- **THEN** the headline shows the current value with a change of 0 and no trend line
- **AND** the session record reads 0-0 with "No matches yet"

#### Scenario: Phase peak in the headline
- **GIVEN** Buckler reports a peak of 1,642 MR this phase for the character being played, and the current MR is 1,619
- **WHEN** the Session screen is shown
- **THEN** the headline shows "Peak this phase 1,642" next to the current value

#### Scenario: Session record in the headline
- **GIVEN** the user has played 18 Rank Matches this session, winning 10 and losing 8
- **WHEN** the Session screen is shown
- **THEN** the headline shows 10-8 with "18 matches" and 55.56% under it
- **AND** the session record is not repeated in a line below the scouting card

## ADDED Requirements

### Requirement: Point change per ranked match
Each Rank Match entry in the battle history SHALL show the LP or MR change (per the Session's toggle) the match caused: the value at the user's next Rank Match with the same character in the same phase, or in a profile fetched after the match, minus the value at this match. The change SHALL be blank when that value is not known yet, is in another phase, or is a placement or unearned value, and for other battle types.

#### Scenario: MR change per ranked match
- **GIVEN** the Session shows MR, and three consecutive JURI Rank Matches were recorded at 1500, 1512 and 1498 MR
- **WHEN** the battle history is shown
- **THEN** the first two entries show +12 and -14

#### Scenario: LP change follows the toggle
- **GIVEN** the same matches were recorded at 18,900, 18,987 and 18,950 LP
- **WHEN** the user switches the Session to LP
- **THEN** the first two entries show +87 and -37

#### Scenario: Latest match before a fresh profile
- **GIVEN** the latest Rank Match was played after the last profile fetch
- **WHEN** the battle history is shown
- **THEN** that entry shows no change
- **AND** after a profile fetched later reports the new value, the entry shows the change

#### Scenario: Phase boundary
- **GIVEN** a Rank Match was the user's last one with that character in Phase 13, and the next one is in Phase 14
- **WHEN** the battle history is shown
- **THEN** the Phase 13 entry shows no change

#### Scenario: Other battle types
- **GIVEN** the battle history shows All Match and includes a Casual Match
- **WHEN** the battle history is shown
- **THEN** the Casual Match entry shows no LP or MR change
