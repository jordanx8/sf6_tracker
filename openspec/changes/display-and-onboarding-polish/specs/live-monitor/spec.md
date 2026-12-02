# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
