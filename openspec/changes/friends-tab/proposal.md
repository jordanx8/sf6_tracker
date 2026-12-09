# Proposal

## Why

To find out which friends are on and where, or when someone last played, the user has to open Buckler in a browser. The app is already logged in to Buckler, and it already stores every match the user has played against those friends. Buckler's friend list returns everyone's status in one request, so a Friends screen costs very little.

## What Changes

- **New Friends screen** in the navigation rail. It lists the user's mutual Buckler friends with:
  - online status as Buckler names it (for example Offline or Menu), plus the Battle Hub server or custom room when the friend is in one
  - when they last played
  - their main character with its LP and MR
  - the user's all-time win/loss record against them, from local match history
- **Fetched on demand:** the list is fetched when the screen opens. The result is reused for 5 minutes, and a refresh button fetches it again right away. The screen shows how long ago the data was fetched.
- **No background polling and no storage:** friend data is not part of the sync cycle and is not saved to the match store.
- **Mutual friends only:** Following and Followers are out of scope.

## Capabilities

### New Capabilities
- `friends-list`: the Friends screen. It covers fetching the mutual friend list from Buckler on demand, caching it, showing presence and last played, and the user's record against each friend.

### Modified Capabilities
- `desktop-shell`: "Navigation shell" adds a Friends entry to the rail.

## Impact

- **Backend:** a new `BucklerClient` call for `fighterslist/friend`, a friends API endpoint with a 5-minute in-memory cache, and a grouped head-to-head query over `battle.player2_short_id`, which is already indexed.
- **Frontend:** a new Friends screen and route, a rail entry, and the API types.
- **Docs and tooling:** a new row in `docs/buckler-endpoints.md`, and `capture-buckler` also saves the friend page for test fixtures.
- **Buckler load:** at most one extra request per 5 minutes, and only while the user is opening or refreshing the Friends screen.
