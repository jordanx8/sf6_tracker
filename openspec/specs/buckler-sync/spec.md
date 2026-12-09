# buckler-sync Specification

## Purpose

Keeps the local store current by authenticating to Buckler's Boot Camp through an interactive browser login and periodically fetching the user's matches, profile, and current opponents' profiles, resilient to Buckler site redeploys.

## Requirements

### Requirement: Interactive browser login
When no valid Buckler session exists, the system SHALL let the user log in through a visible browser window showing the real CAPCOM ID login page. The user enters credentials themselves. The window SHALL close automatically once Buckler shows the user as logged in.

#### Scenario: Successful login
- **WHEN** the user clicks "Log in to Buckler" and completes CAPCOM ID login in the opened window
- **THEN** the window closes, the app shows the logged-in fighter name, and syncing begins

#### Scenario: Login window closed early
- **WHEN** the user closes the login window without completing login
- **THEN** the app remains in the logged-out state, keeps all local features usable, and continues to offer the login action

### Requirement: Credentials are never stored
The system MUST NOT read, store, or auto-fill the user's CAPCOM ID password. Only the browser session needed to stay logged in SHALL be kept, and only in the app's local data directory.

#### Scenario: No password persisted
- **WHEN** the app's data directory and settings are inspected after a login
- **THEN** no CAPCOM ID password is present in any file the app writes

### Requirement: Session reuse and expiry handling
The system SHALL reuse a saved session across app restarts. When Buckler rejects the session, the system SHALL pause syncing and prompt the user to log in again. It SHALL NOT open the login window without user action.

#### Scenario: Restart with valid session
- **GIVEN** the user logged in during a previous run and the session is still valid
- **WHEN** the app starts
- **THEN** syncing starts without showing a login window

#### Scenario: Session expires mid-use
- **WHEN** a sync request is rejected because the session expired
- **THEN** syncing pauses, a "session expired, log in" prompt is shown, and no login window appears until the user clicks the prompt

### Requirement: Resilience to Buckler redeploys
The system SHALL discover Buckler's current site build identifier itself. On a not-found response from a build-specific URL, it SHALL refresh the identifier and retry once before reporting an error.

#### Scenario: Buckler redeployed between polls
- **GIVEN** the cached build identifier became stale because Buckler was redeployed
- **WHEN** the next sync request returns not-found
- **THEN** the system resolves the new identifier, retries, and the sync cycle succeeds without user action

### Requirement: Periodic sync of new matches
While the app is running and logged in, the system SHALL fetch the user's battle log on a fixed interval (45 seconds by default, configurable, minimum 30 seconds) and on manual request. It SHALL store each match not already present, identified by replay ID.

#### Scenario: New match appears
- **WHEN** the user finishes a match and the next sync cycle runs
- **THEN** the match is stored and appears in the app's screens without a restart

#### Scenario: Already-known match
- **WHEN** a fetched match's replay ID is already stored, whether from a previous sync or from the LPP6 import
- **THEN** no duplicate record is created

#### Scenario: Gap since last run
- **GIVEN** the user played matches while the app was closed
- **WHEN** the app syncs after starting
- **THEN** it fetches older battle-log pages until it reaches already-known matches, storing every match Buckler still provides

### Requirement: All battle types synced
The system SHALL sync matches of every battle type Buckler provides (Rank, Casual, Battle Hub, Custom Room), storing each match's type.

#### Scenario: Battle Hub match stored
- **WHEN** the user plays a Battle Hub match and a sync cycle runs
- **THEN** the match is stored with battle type Battle Hub

### Requirement: Profile and opponent refresh
When new matches are found, the system SHALL refresh the user's profile (current LP, MR, per-character league info, battle stats) and fetch the profile of the most recent opponent.

#### Scenario: Opponent profile fetched after match
- **WHEN** a sync cycle stores a new match against an opponent
- **THEN** that opponent's profile data is available to the live monitor

### Requirement: Error reporting and backoff
The system SHALL show the current sync status (last successful sync time, in-progress, or error with reason). On consecutive failures it SHALL lengthen the retry interval up to a maximum of 5 minutes, and return to the normal interval after a success.

#### Scenario: Buckler unreachable
- **WHEN** sync requests fail due to network errors
- **THEN** the status shows the error, retries slow down, and all local data remains viewable

#### Scenario: Offline use
- **WHEN** the app starts with no network or while logged out
- **THEN** every screen works from locally stored data and indicates that data is not live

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
