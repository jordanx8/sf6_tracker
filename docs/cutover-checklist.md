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
- [x] Play a match. It appears in SF6 Tracker within one sync cycle and is not duplicated after a re-import. (2026-12-01: 7 live Ranked matches each stored within about a minute, no duplicates.)
- [ ] Monitor: current LP and MR equal LPP6's `current_lp.txt` / `current_mr.txt`.
- [ ] Monitor: opponent name, character, LP and MR equal LPP6's Opponent Data.
- [x] Monitor: MR ranking (region / character / all) equals LPP6's Master Rating Ranking.
- [ ] Monitor: battle-stat averages and gauge usage equal LPP6's.
- [ ] Analytics totals equal LPP6's for two more filter combinations:
  - [ ] ______________________ LPP6: ____ SF6 Tracker: ____
  - [ ] ______________________ LPP6: ____ SF6 Tracker: ____
- [ ] Re-import LPP6 one last time (adds anything LPP6 saw that Buckler no longer shows), then close LPP6 for good.

## Redesign check: every LPP6 statistic still has a home (2026-12-01)

Checked against the redesigned screens with the imported data.

| LPP6 screen / panel | Where it is now | Checked |
|---|---|---|
| Monitor: current LP/MR and session delta | Session headline (plus a trend line) | yes, 1,600 MR +18 |
| Monitor: recent (session) win rate | Session: set strip and "This session" line | yes |
| Monitor: character last 100 | Session: "More from this session" | yes, 52% (52W 48L) |
| Monitor: character vs opponent's character (phase) | Session: current matchup card | yes, AKUMA vs JP 66.7% |
| Monitor: character vs all (phase) | Session: "More from this session" | yes, 54.1% |
| Monitor: opponent data, record, character usage | Session: scouting card, plus usage tables lower down | yes, 6 - 3, INGRID 1,718 (1,740) |
| Monitor: battle history with max streaks | Session: battle history column | yes |
| Monitor: MR ranking | Session: Master Rating ranking | yes, 167/1,506 · 3,600/35,380 · 75,756 |
| Monitor: average over last 100 | Session: averages card | yes, 7.7 / 9.5 / 8.70% / 0.7 |
| Monitor: Drive / SA gauge usage | Session: gauge cards | yes, Parry 8.47, SA3 47.61 |
| Monitor: opponent name toggle | Session: "Opponent names" switch | yes |
| Analytics: filters (character, opponent, date, type, input) | Matchups: filter chips | yes |
| Analytics: battle log, sets, by opponent, search | Matchups: Battle log tab | yes, 707 / 50.07%, 322 sets / 52.24% |
| Analytics: win rate, league, trend, time, detailed tabs | Matchups: tabs under the log | yes |
| Points: chart, current/change, min/avg/max | Rank journey | yes, ARJUN 19,263 +263, 19,448 / 18,920 / 19,185 |
| Points: count by character | Rank journey: "By opponent character" | yes, 46 matches 43.48% |
| Season history: final league results | Calendar: "Final league results" | yes, Phase 10 from LPP6 |
| Season history: phase totals by type and character | Calendar: "This phase" | yes, Phase 10 2,109 matches |
