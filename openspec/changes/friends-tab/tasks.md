# Tasks

## 1. Buckler friend list

- [x] 1.1 Add `BucklerClient.friends()`, which fetches `fighterslist/friend` through `next_data`. Verify with a client test using the fake transport, including a stale build id (404, then success) and a session-expired redirect.
- [x] 1.2 Add `fighterslist/friend` to `capture-buckler`. Commit a scrubbed fixture `backend/tests/fixtures/buckler/friend.json` with fake names and ids, at least one Offline entry, one "Menu" entry, and one with Hub detail and one with custom room detail filled in. Verify that the capture command saves `friend.json` and that the fixture contains no real fighter names.
- [x] 1.3 Add `summarize_friend()` in `buckler/normalize.py`, returning the flat shape from the design. Verify with unit tests against the fixture, covering missing keys, an unknown status name, Hub location and custom room location (with passcode).
- [x] 1.4 Document the endpoint in `docs/buckler-endpoints.md` with its response fields, the `friendship: 3` meaning, and the observed status values. Verify that the table row matches the fixture.

## 2. Friends API

- [x] 2.1 Add a grouped head-to-head query for a list of short_ids that returns the total record and a per-battle-type breakdown through `record()`. Verify with stats tests: a friend with mixed-type matches, a friend with none, and imported LPP6 matches counted.
- [x] 2.2 Add `GET /api/friends` with the 5-minute in-memory cache, `?refresh=1`, `fetched_at`, ordering (online first, then `last_play_at` newest first, then name), and a stale result plus `error` when a fetch fails. Verify with API tests: a second call within 5 minutes makes no Buckler request, the cache expires after 5 minutes (simulated clock), refresh skips the cache, a failure falls back to the stale result, and session expiry returns the logged-out state without starting a login.
- [x] 2.3 Verify that the sync cycle never requests the friend list: a sync test asserts that no `fighterslist` URL is requested over several cycles.
- [x] 2.4 Regenerate the API types with `npm run gen:api`, and verify `frontend/src/api/schema.d.ts` includes the friends response.

## 3. Friends screen

- [x] 3.1 Add `friends` to the screen ids, labels and routes in `lib/nav` and `App.tsx`, and a Friends icon to the rail. Verify with a nav test that the route renders and that `last_screen: friends` restores it.
- [x] 3.2 Build `screens/Friends.tsx`. Each row shows:
  - an online/offline dot and Buckler's status name
  - the Hub or room detail
  - "Last played …" as a relative time
  - the main character with LP and MR
  - the W-L record, with a per-type breakdown in a tooltip, or "No matches"

  Verify with component tests for each status case and the never-played case.
- [x] 3.3 Add the header with "checked Xm ago" and a refresh button, plus the empty, logged-out, session-expired and fetch-failed-with-stale-list states, using the existing log-in prompt. Verify with component tests that refresh calls `?refresh=1` and that no login window opens without a click.
- [x] 3.4 Check the screen in the Day and Night themes. Times should follow the Windows time format through `lib/format.ts`. Verify in the running app.

## 4. Integration

- [x] 4.1 Run the backend and frontend test suites. Then open the Friends screen in the running app while logged in, leave and reopen it within 5 minutes, and confirm in the request log that only one `fighterslist/friend` request was made, and another after a refresh.

## Workflow follow-up

- Archive `display-and-onboarding-polish` before this change. This change's `desktop-shell` delta builds on that change's Navigation shell wording.
