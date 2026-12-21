## 1. Backend: running set score and point change

- [x] 1.1 In `stats/monitor.py`, add the running set score to each `recent` item (`set_wins`, `set_losses`): walk the filtered history oldest to newest, reset on a new opponent, draws count for neither, and count a set cut off at the 30th row from its real start (design D2)
- [x] 1.2 Add `lp_change` and `mr_change` to each Rank Match `recent` item: the next Rank Match with the same character in the same phase minus this match; the latest match uses a profile fetched after it in the same phase; placement or unearned values, another phase, or an unknown next value give `null`; other battle types give `null` (design D3)
- [x] 1.3 Backend tests in `tests/test_stats.py`: running set score for lose-win-win (0-1, 1-1, 2-1), a set cut off by the list (3-0, 4-0), a draw inside a set; MR and LP changes for three JURI matches (+12/-14, +87/-37); a next match with another character skipped; latest match blank without a fresh profile and filled with one; phase boundary blank; placement LP blank; Casual match blank in All Match

## 2. Frontend: battle history rows

- [x] 2.1 Add `set_wins`, `set_losses`, `lp_change`, `mr_change` to the monitor `recent` item type in `api/types.ts`
- [x] 2.2 In `screens/Session.tsx`, show the running set score instead of the round score, the change for the Session's LP/MR toggle as a signed colored number (blank when null), and the hover text "<date and time> · rounds W-L" (design D4)
- [x] 2.3 Component tests: a three-match set reads 0-1, 1-1, 2-1; a ranked row shows +12 in MR and +87 after switching to LP; a null change shows nothing; the hover text has the round score

## 3. Frontend: session record in the headline

- [x] 3.1 Add the "This session" block to `Headline`: wins-losses large in the win/loss colors, "<n> matches · <win rate>" under it, "No matches yet" when there are none; remove the "This session: ..." line under the scouting card
- [x] 3.2 Component tests: 10-8 with "18 matches" and 55.56%; 0-0 with "No matches yet"; the old line is gone

## 4. Integration

- [x] 4.1 Run frontend tests, `tsc`, `oxlint`, backend `pytest` and `openspec validate session-history-sets-and-points --strict`; update the README's Session section; check the Session screen in the app (set scores, LP/MR changes switching with the toggle, the headline record)
