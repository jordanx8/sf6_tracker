# friends-list Specification

## Purpose

Shows the user's mutual Buckler friends on demand: who is online and where, when each last played, their main character and rank, and the user's record against them from local history.

## Requirements

### Requirement: Mutual friend list
The Friends screen SHALL list the user's mutual friends as Buckler reports them. It SHALL NOT include fighters the user only follows or who only follow the user.

#### Scenario: Friends shown
- **GIVEN** the user is logged in to Buckler and has mutual friends
- **WHEN** the user opens the Friends screen
- **THEN** each mutual friend is listed with their fighter name and platform

#### Scenario: No friends
- **GIVEN** the user has no mutual friends on Buckler
- **WHEN** the user opens the Friends screen
- **THEN** the screen says the user has no friends on Buckler yet

### Requirement: Fetch on open with a 5-minute cache
The app SHALL fetch the friend list from Buckler when the Friends screen opens, unless it has a result less than 5 minutes old. In that case it SHALL show the cached result without contacting Buckler.

#### Scenario: First open
- **WHEN** the user opens the Friends screen and no friend list was fetched in the last 5 minutes
- **THEN** the app fetches the friend list from Buckler and shows it

#### Scenario: Reopen within 5 minutes
- **GIVEN** the friend list was fetched 2 minutes ago
- **WHEN** the user leaves the Friends screen and opens it again
- **THEN** the cached list is shown and no request is sent to Buckler

#### Scenario: Reopen after 5 minutes
- **GIVEN** the friend list was fetched 6 minutes ago
- **WHEN** the user opens the Friends screen
- **THEN** the app fetches the friend list from Buckler again

### Requirement: Manual refresh and data age
The Friends screen SHALL show how long ago the friend list was fetched. It SHALL offer a refresh action that fetches the list from Buckler immediately, even if the cache is still fresh.

#### Scenario: Refresh
- **GIVEN** the friend list was fetched 1 minute ago
- **WHEN** the user clicks refresh
- **THEN** the app fetches the friend list from Buckler and the age resets to "just now"

### Requirement: No background friend polling
The app MUST NOT fetch the friend list as part of the periodic sync cycle or while the Friends screen is not being opened or refreshed. It MUST NOT store friend presence data in the match store.

#### Scenario: Friends screen never opened
- **WHEN** the app runs a full session without the user opening the Friends screen
- **THEN** no friend-list request is sent to Buckler

#### Scenario: Sync cycle
- **WHEN** a periodic sync cycle runs
- **THEN** it does not request the friend list

### Requirement: Online status and location
For each friend, the screen SHALL show their online status using Buckler's own status name, and SHALL mark whether they are online or offline. When the friend is in a Battle Hub or a custom room, the screen SHALL show which one.

#### Scenario: Offline friend
- **WHEN** Buckler reports a friend's status as "Offline"
- **THEN** the friend is shown as offline with the label "Offline"

#### Scenario: Online in a menu
- **WHEN** Buckler reports a friend's status as "Menu"
- **THEN** the friend is shown as online with the label "Menu"

#### Scenario: In a Battle Hub
- **WHEN** Buckler reports a friend in a Battle Hub
- **THEN** the friend is shown as online with the Hub's region and server number

#### Scenario: In a custom room
- **WHEN** Buckler reports a friend in a custom room
- **THEN** the friend is shown as in a custom room, noting whether it requires a passcode

#### Scenario: Unrecognized status
- **WHEN** Buckler reports a status name the app has not seen before
- **THEN** that name is shown as Buckler gives it

### Requirement: Last played
For each friend, the screen SHALL show when they last played as a relative time (for example, "3h ago" or "26d ago"), labeled as last played rather than last online.

#### Scenario: Recently played friend
- **WHEN** Buckler reports a friend last played 3 hours ago
- **THEN** the friend's row shows "Last played 3h ago"

### Requirement: Main character and rank
For each friend, the screen SHALL show their favorite character with that character's LP and MR, as Buckler reports them.

#### Scenario: Friend's main shown
- **WHEN** a friend's favorite character is Ken with LP and MR values
- **THEN** the friend's row shows Ken with that LP and MR

### Requirement: Record against each friend
For each friend, the screen SHALL show the user's all-time win/loss record against them, computed from the full local match history across all battle types, including imported LPP6 matches. It SHALL also make the per-battle-type breakdown available.

#### Scenario: Friend played before
- **GIVEN** the local history has 7 wins and 5 losses against a friend across Casual and Custom Room matches
- **WHEN** the Friends screen shows that friend
- **THEN** the row shows a 7-5 record, and the breakdown by battle type is available

#### Scenario: Friend never played
- **GIVEN** the local history has no matches against a friend
- **WHEN** the Friends screen shows that friend
- **THEN** the row shows that there are no matches against them

### Requirement: Friend ordering
The screen SHALL list online friends first, then all friends by most recent last-played time.

#### Scenario: Mixed statuses
- **GIVEN** friend A is offline and played 1 hour ago, and friend B is online and played 2 days ago
- **WHEN** the Friends screen shows them
- **THEN** friend B is listed above friend A

### Requirement: Logged out and offline behavior
When the user is logged out, the Buckler session has expired, or Buckler is unreachable, the Friends screen SHALL say why the list is unavailable and offer the existing log-in action where relevant. It MUST NOT open the login window without user action.

#### Scenario: Session expired
- **WHEN** the user opens the Friends screen and Buckler rejects the session
- **THEN** the screen shows the "session expired, log in" prompt and no login window opens until the user clicks it

#### Scenario: Buckler unreachable with a cached list
- **GIVEN** a friend list was fetched earlier
- **WHEN** a refresh fails because Buckler is unreachable
- **THEN** the screen keeps showing the earlier list with its age and reports that the refresh failed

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
