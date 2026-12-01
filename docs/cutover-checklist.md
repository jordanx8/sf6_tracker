# Cutover checklist: LPP6 to SF6 Tracker

Run both apps side by side for a few sessions, compare the numbers, then retire LPP6.
Keep the LPP6 folder and the backup in `%LOCALAPPDATA%\sf6_tracker\backups\`.

## Already verified (imported data vs LPP6 screenshots, 2026-12-01)

| Check | LPP6 | SF6 Tracker | Match |
|---|---|---|---|
| Import: battles / snapshots | 7,710 / 14 | 7,710 / 14 | yes |
| Import: W / L / D | 4089 / 3620 / 1 | 4089 / 3620 / 1 | yes |
| Analytics: Phase 13, Rank Match | 707 battles, 50.07% | 707 battles, 50.07% | yes |
| Analytics: consecutive-match sets | 322 sets, 52.24% | 322 sets, 52.24% | yes (rows identical) |
| Monitor: AKUMA Last 100 | 52% (52W 48L) | 52% (52W 48L) | yes |
| Monitor: AKUMA vs JP, Phase 14 | 66.7% (2W 1L) | 66.7% (2W 1L) | yes |
| Points: ARJUN, Phase 13 | 46 battles, 43.48%, current 19,263, max 19,448 | same | yes |
| Points: ARJUN min / average | -1 / 15,014 (placeholder counted) | 18,920 / 19,185 | intentional fix |
| Live sync: 20 Buckler replays vs LPP6 rows | - | identical, all 33 fields | yes |
| Live: MR ranking region / character | 167/1,504 · 3,602/35,348 | 167/1,506 · 3,600/35,380 | yes (a few hours later) |
| Live: opponent usage (screenshot opponent), Phase 14 | INGRID 1718/1740, 233 battles, 58% | same | yes |
| Live: opponent usage, Phase 13 | INGRID 1807/1830, 499 battles, 56% | same | yes |

## To do after logging in to Buckler

- [x] `sf6_tracker capture-buckler` succeeds for every endpoint (8/8). `docs/buckler-endpoints.md` updated.
- [ ] Play a match. It appears in SF6 Tracker within one sync cycle and is not duplicated after a re-import.
- [ ] Monitor: current LP and MR equal LPP6's `current_lp.txt` / `current_mr.txt`.
- [ ] Monitor: opponent name, character, LP and MR equal LPP6's Opponent Data.
- [x] Monitor: MR ranking (region / character / all) equals LPP6's Master Rating Ranking.
- [ ] Monitor: battle-stat averages and gauge usage equal LPP6's.
- [ ] Analytics totals equal LPP6's for two more filter combinations:
  - [ ] ______________________ LPP6: ____ SF6 Tracker: ____
  - [ ] ______________________ LPP6: ____ SF6 Tracker: ____
- [ ] Re-import LPP6 one last time (adds anything LPP6 saw that Buckler no longer shows), then close LPP6 for good.
