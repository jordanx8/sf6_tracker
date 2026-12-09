## ADDED Requirements

### Requirement: Character actually played
For each synced match, the system SHALL store the character each player actually fought with. When a player picked Random on character select, the system SHALL store the character Random gave them and SHALL record that Random was picked.

#### Scenario: Opponent picks Random
- **GIVEN** Buckler reports that the opponent picked Random and fought as KEN
- **WHEN** the match is synced
- **THEN** the match is stored with KEN as the opponent's character
- **AND** the match records that the opponent picked Random

#### Scenario: User picks Random
- **GIVEN** Buckler reports that the user picked Random and fought as JURI
- **WHEN** the match is synced
- **THEN** the match counts as a JURI match for the user, and records that the user picked Random

#### Scenario: Normal pick
- **WHEN** both players picked their character directly
- **THEN** neither player is recorded as having picked Random

### Requirement: Repair stored Random picks
Matches already stored with the Random character id SHALL be marked as Random picks. The system SHALL replace their character with the one actually played for every such match Buckler still lists, walking the full battle log once for this. Matches Buckler no longer lists, or that came from an LPP6 import without the played character, SHALL stay marked as Random picks and be shown as "Random".

#### Scenario: Match still in Buckler's log
- **GIVEN** a stored Rank match against an opponent shows the Random character id
- **AND** Buckler's Rank battle log still lists that match, with the opponent playing MARISA
- **WHEN** the next sync runs
- **THEN** the stored match shows MARISA as the opponent's character and records that the opponent picked Random

#### Scenario: Match no longer listed
- **GIVEN** a stored match with the Random character id is older than anything Buckler still lists
- **WHEN** the sync runs
- **THEN** the match stays marked as a Random pick and is shown with the character "Random"

#### Scenario: One full walk only
- **GIVEN** the repair walk has already run once
- **WHEN** later syncs run while unrepairable Random matches remain
- **THEN** each sync stops at the first match it already has, as usual
