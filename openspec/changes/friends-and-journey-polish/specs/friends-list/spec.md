## ADDED Requirements

### Requirement: Search friends by name
The Friends screen SHALL offer a search box that limits the list to friends whose fighter name contains the typed text, ignoring case. Matching friends SHALL keep the screen's normal order. While a search is active, the subtitle SHALL show how many friends match out of the total. The search text SHALL be cleared when the user leaves the Friends screen.

#### Scenario: Filter by part of a name
- **GIVEN** the user has friends named "Ryuken", "kenji_88" and "Blanka"
- **WHEN** the user types "KEN" in the search box
- **THEN** only "Ryuken" and "kenji_88" are listed, in their usual order
- **AND** the subtitle shows "2 of 3 friends"

#### Scenario: No friend matches
- **WHEN** the typed text matches no friend's name
- **THEN** the screen says no friends match the search instead of showing an empty list

#### Scenario: Clear the search
- **GIVEN** a search is active
- **WHEN** the user clears the search box
- **THEN** every friend is listed again and the subtitle returns to its normal text

#### Scenario: Search does not survive leaving the screen
- **GIVEN** the user searched for "ken"
- **WHEN** the user opens another screen and then returns to Friends
- **THEN** the search box is empty and every friend is listed

### Requirement: Record opens the head-to-head battle log
When the user has played a friend, clicking that friend's record SHALL open the Matchups screen on its battle log, limited to matches against that friend over all time and all battle types, so the record shown there matches the one on the Friends screen. The user's saved Matchups filters SHALL NOT change as a result. A friend with no matches SHALL have no such link.

#### Scenario: Open a friend's matches
- **GIVEN** the local history has 7 wins and 5 losses against a friend across Casual and Custom Room matches, in earlier phases
- **WHEN** the user clicks that friend's 7-5 record
- **THEN** the Matchups screen opens on the battle log, listing only matches against that friend
- **AND** its head-to-head summary shows 7 wins and 5 losses

#### Scenario: Saved filters are kept
- **GIVEN** the user's saved Matchups filters are the current phase and Rank Match
- **WHEN** the user opens a friend's matches from the Friends screen and then opens Matchups again from the navigation
- **THEN** Matchups shows the current phase and Rank Match, with no friend selected

#### Scenario: Friend never played
- **GIVEN** the local history has no matches against a friend
- **WHEN** the user clicks that friend's "No matches" text
- **THEN** nothing happens and the user stays on the Friends screen
