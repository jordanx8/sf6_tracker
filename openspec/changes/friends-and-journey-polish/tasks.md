# Tasks

## 1. Rank Journey capitalization and label casing

- [x] 1.1 Change `SCREEN_LABELS.journey` in `frontend/src/lib/nav.ts` and both `ScreenLayout` titles in `screens/Journey.tsx` to "Rank Journey"; update the expectation in `components/onboarding.test.tsx`; verify `npm test` passes in `frontend/`
- [x] 1.2 Update README mentions of the screen name (heading, image alt text, prose) to "Rank Journey", leaving past CHANGELOG entries unchanged; verify with `grep -rn "Rank journey" frontend/src README.md` returning nothing

- [x] 1.3 Rename the Matchups tabs in `screens/Matchups.tsx` (`TABS`) to "Battle Log", "By Character", "By League", "Trend", "Time of Day", "Detailed"; verify the tabs read that way in a Matchups test or in the running app
- [x] 1.4 Make the filters fully Title Case: the "Their input" chip in `components/FilterChips.tsx` becomes "Their Input"; in `components/filterControls.tsx` the `CharacterSelect` default "All characters" becomes "All Characters", and "All time" and "Custom range" become "All Time" and "Custom Range" (both the menu items and `phaseLabel`); update the matching lookups in `components/ui.test.tsx`; verify `npm test` passes
- [x] 1.5 In `components/analyticsTabs.tsx`, rename the battle log columns "Player2 UserName/Character/Control/LP/MR" to "Opponent", "Character", "Control", "LP", "MR" (the opponent is implied after the "Opponent" column; the user's own columns keep "My"), and fix "Loses" to "Losses"; verify with `grep -n "Player2\|Loses" frontend/src/components/analyticsTabs.tsx` returning nothing and the columns reading correctly in the running app
- [x] 1.6 Change the Rank Journey "By opponent character" table headers in `screens/Journey.tsx` to "Opponent Character", "Matches", "Wins", "Losses", "Win Rate"; verify they match the Matchups "By Character" table in the running app
- [x] 1.7 Show Buckler's character id 254 (picked Random on character select) as "Random" instead of "#254" wherever a character name is shown (`charName` in `lib/format.ts`); verify with a unit test in `lib/logic.test.ts` and the Matchups grid header in the running app
- [x] 1.8 Capitalize the Matchups header caption under the battle count from "battles · 49.91%" to "Battles · 49.91%" in `screens/Matchups.tsx`; verify in the running app

## 2. Friend search

- [x] 2.1 Add a search field (search icon, clear button) to the Friends screen header that filters `data.friends` by fighter name, ignoring case and keeping order (design D1); verify with a `Friends.test.tsx` case covering "KEN" matching "Ryuken" and "kenji_88" but not "Blanka"
- [x] 2.2 Show "N of M friends" in the subtitle while a search is active, and a "No friends match" empty state when nothing matches; verify with `Friends.test.tsx` cases for both, plus clearing the search restoring the full list and normal subtitle
- [x] 2.3 Verify the search does not persist: a `Friends.test.tsx` case that unmounts and remounts the screen and finds an empty search box with every friend listed

## 3. Friend record opens the head-to-head battle log

- [x] 3.1 In Matchups, add a one-off view when the URL has `scope=all`: render from a transient state (all phases, all battle types, Battle log tab, saved mode) and send chip edits to it, never to the saved state (design D2); verify with a Matchups test that the battles request uses `phase=null`, `battle_type=null` and the opponent id, and that no settings update is sent
- [x] 3.2 Verify that clearing the head-to-head banner, or opening Matchups without params, shows the saved filters again; a Matchups test that starts with saved current-phase Rank Match filters, enters via `scope=all`, clears the banner, and checks the chips
- [x] 3.3 Make the record cell a keyboard-focusable link-style button for friends with matches, navigating to `/matchups?opponent=<short_id>&name=<encoded fighter_id>&scope=all`; keep the breakdown tooltip and leave "No matches" plain (design D3); verify with `Friends.test.tsx` cases checking the navigation target and that "No matches" has no button
- [x] 3.4 Check in the running app that clicking a friend's record shows the same W-L in the Matchups banner as on the Friends screen, and that Matchups opened from the rail afterwards still shows the saved filters

## 4. Rank Journey streak labels

- [x] 4.1 Add a pure label-placement helper (for example `frontend/src/lib/chartLabels.ts`) implementing design D4: estimated widths, best/low first, then streaks longest first, skipping overlaps, clamped to the plot with edge alignment; verify with unit tests for crowded streaks (no overlaps, longest kept), a streak ending at the best point (best kept, streak dropped), and a streak at the right edge (`textAnchor: end`, inside the plot)
- [x] 4.2 Render `JourneyChart` streak bands without built-in labels, and draw shown labels and best/low labels at the helper's positions once the plot width is known; verify `data-streaks` still lists every streak and a component test finds only the labels the helper chose
- [x] 4.3 Add the streak length to the chart tooltip for any hovered match inside a streak (design D5); verify with a `ChartTooltip` test showing "4-win streak" for an index in a streak and nothing for one outside
- [x] 4.4 Check in the running app, with a phase holding several hundred matches, that streak labels no longer overlap each other or the best label, and refresh `docs/images/journey.png` if the README screenshot changed visibly

## 6. Random picks use the character actually played

- [x] 6.1 Add migration `003_random_pick.sql`: `player1_random_pick` / `player2_random_pick` columns (default 0), flag existing rows whose character is 254, and create the `maintenance` table; verify with a backend test that migrates a store holding a 254 row and finds it flagged
- [x] 6.2 In `replay_to_battle`, store `playing_character_id` (falling back to `character_id`) and set the Random-pick flag when `character_id` is 254, for both players (design D7); verify with `test_buckler.py` cases for an opponent Random pick, a user Random pick, and a normal pick
- [x] 6.3 Flag LPP6-imported rows whose character is 254 as Random picks; verify with a `test_lpp6_import.py` case
- [x] 6.4 In the sync cycle, repair stored 254 rows from fetched Random-pick replays, and do one full walk of every battle type's pages while unresolved rows exist and the `random_repair` marker is unset; verify with sync tests that a stored 254 row is repaired from a later page, that the marker stops a second full walk, and that a normal cycle still stops at the first known match
- [x] 6.5 Expose `my_random_pick` / `opponent_random_pick` in `battle_dict` and the frontend `Battle` type; verify with a `test_stats.py` assertion on the battles API
- [x] 6.6 Show a dice icon with the tooltip "Picked Random" after the opponent's character in the battle log's Character column; verify with a component test and in the running app

## 5. Integration

- [x] 5.1 Run `npm test` and the type check/lint in `frontend/`, and `openspec validate friends-and-journey-polish --strict`; verify all pass
