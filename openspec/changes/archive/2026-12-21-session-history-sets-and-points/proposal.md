## Why

The Session screen's battle history shows each match's round score (2-1, 0-2), which says little once you play sets: what you want to know is how the set against that opponent is going. It also doesn't show what each ranked match did to your LP or MR, so you can't see which wins and losses moved you. And the session's overall record (matches, wins-losses, win rate) is a small muted line below the scouting card, easy to miss.

## What Changes

- Battle history rows show the **running set score** instead of the round score: the score of the set against that opponent (consecutive matches against them, the definition the set strip already uses) after that match. A three-match set lost, won, won reads 0-1, 1-1, 2-1 from oldest to newest. The score counts the whole set, even when the set's earlier matches are beyond the rows shown. The round score moves to the row's hover text.
- Ranked rows in the battle history show the **LP or MR change** that match caused, following the Session's LP/MR toggle (for example +18 or -16). Rows of other battle types show none. The change is left blank when it can't be known yet (the latest match before a fresh profile arrives) or isn't meaningful (across a phase change, or from a placement or unearned value).
- The Session headline shows the **session record** in its own block: wins-losses large, with the match count and win rate under it. The small "This session: ..." line under the scouting card is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `live-monitor`: "Recent battle history and streaks" changes from round score to running set score; "Session headline with trend" adds the session record; a new requirement, "Point change per ranked match", adds the per-match LP/MR change.

## Impact

- Backend: `stats/monitor.py` adds four fields to each `recent` item (`set_wins` and `set_losses` for the running set score, `lp_change` and `mr_change`), computed from stored matches and the cached profile. No schema change, no new Buckler requests.
- Frontend: `screens/Session.tsx` (battle history rows, `Headline`, removal of the session line), `api/types.ts` (the monitor `recent` item type).
- Tests: backend monitor tests for set scores and point changes; Session component tests for the rows and the headline record.
