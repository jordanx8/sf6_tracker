# Proposal

## Why

The Friends screen is hard to use with a long friend list, and the record shown for each friend can't be clicked through to the matches behind it. On the Rank journey chart, the win-streak labels pile on top of each other once a range holds a few hundred matches, and they collide with the "best" label almost every time a streak ends at a new peak, which is the usual case.

## What Changes

- Friends screen: a search box filters the list by fighter name (case-insensitive). It clears when the screen is left, keeps the existing order, and the subtitle shows "N of M friends" while a search is active.
- Friends screen: clicking a friend's record opens the Matchups battle log for that friend, widened to all time and all battle types so the record shown matches the Friends screen. This view is one-off: the user's saved Matchups filters are not changed. A friend with no matches has no link.
- Rank journey chart: every 4+ win streak is still shaded. Labels are only drawn where they fit. The best and low labels are placed first, then streak labels longest first, and any label that would overlap one already placed is skipped. Labels near the left or right edge are aligned to that edge so they stay inside the chart. Hovering a match inside a streak shows the streak's length in the tooltip.
- Rank Journey screen: the title and the navigation rail entry read "Rank Journey" instead of "Rank journey".
- Label casing made consistent across the app. Screen names, Matchups tabs, filters (chips, dropdown labels and their options) and table column headers use Title Case; card and section titles use sentence case. Specifically:
  - Matchups tabs become "Battle Log", "By Character", "By League", "Trend", "Time of Day", "Detailed".
  - Filters: the "Their input" chip becomes "Their Input", and the dropdown options "All characters", "All time" and "Custom range" become "All Characters", "All Time" and "Custom Range". The dropdown labels ("My Character", "Opponent Character", "Battle Type") already use Title Case and stay as they are.
  - Battle log columns drop the LPP6-era "Player2" prefix: "Opponent", then "Character", "Control", "LP", "MR" (the opponent is implied after the "Opponent" column; the user's own columns keep "My"). The "Loses" typo becomes "Losses".
  - The Matchups header caption "battles · 49.91%" becomes "Battles · 49.91%".
- Random picks: when a player picks Random on character select, the app records the fighter they actually played and keeps a note that Random was picked. Matches already stored with the Random id (254) are flagged and repaired from Buckler where Buckler still lists them; any that can't be repaired show as "Random" instead of "#254". Battle log rows show a dice symbol, with a "Picked Random" tooltip, when the opponent picked Random.
  - The Rank Journey "By opponent character" table headers become "Opponent Character", "Matches", "Wins", "Losses", "Win Rate", matching the Matchups tables.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `friends-list`: adds search by fighter name, and a requirement that a friend's record opens the head-to-head battle log in Matchups over all time without changing saved filters.
- `point-history`: the "Win streaks highlighted" requirement changes from "streak length labeled" to "length labeled on the band when there is room, and always available on hover", with label priority for best/low markers.
- `desktop-shell`: the "Navigation shell" requirement names the rail entry "Rank Journey".
- `buckler-sync`: adds a requirement that synced matches store the character actually played, note a Random pick, and repair stored Random matches.
- `battle-analytics`: adds a requirement that battle log rows mark an opponent's Random pick.

## Impact

- `frontend/src/screens/Friends.tsx`: search field, filtered list, subtitle, clickable record cell.
- `frontend/src/screens/Matchups.tsx`: handle a one-off all-time head-to-head entry from Friends (open the Battle log tab, skip saving filters while in that view).
- `frontend/src/screens/Journey.tsx` and likely a new pure helper (for example in `frontend/src/lib/`) for label placement; chart tooltip gains streak info.
- `frontend/src/lib/nav.ts` and `Journey.tsx` titles, the `onboarding.test.tsx` expectation, and README mentions of the screen name.
- Label cleanup: `components/FilterChips.tsx`, `components/filterControls.tsx`, `components/analyticsTabs.tsx`, the `TABS` list in `screens/Matchups.tsx`, the table headers in `screens/Journey.tsx`, and the label lookups in `components/ui.test.tsx`. No spec names these labels, so no spec change is needed for them.
- Tests: `Friends.test.tsx`, Journey/label-placement unit tests, a Matchups test for the saved-filters guarantee.
- Backend: migration `003` (Random-pick flags, a one-time maintenance marker), the replay conversion in `buckler/models.py`, the sync cycle in `buckler/sync.py`, the LPP6 import, and `stats/core.py::battle_dict` (two new API fields). Frontend `Battle` type and battle log column.
