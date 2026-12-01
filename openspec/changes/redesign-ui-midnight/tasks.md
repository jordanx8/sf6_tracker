# Tasks

## 1. Midnight theme foundation

- [x] 1.1 Create `frontend/src/theme/tokens.ts` with the role palette from design D1 and `theme/chart.ts` for Recharts/SVG; verify with a unit test that every role is defined and is a valid hex color
- [x] 1.2 Rebuild the MUI theme in `theme/index.ts` from the tokens (palette, typography, Paper/Table/Tabs/Chip/Popover overrides) and remove `frontend/src/theme.ts`; verify `npm run typecheck` passes and no screen file contains a hex color (a test greps `src/screens` and `src/components`)
- [x] 1.3 Add the `<Num>` component with a tabular monospaced stack (design D2) and use it for every live number in existing components; verify with a component test that it renders fixed-width digits and grouping (1,619)
- [x] 1.4 Add a contrast test that computes WCAG ratios for every text role on the page and card surfaces (at least 4.5:1) and for win/loss/gain on cards (at least 3:1); verify it passes, adjusting token values if not
- [x] 1.5 Make `ResultBadge`, the set marker and the heat cell carry a non-color cue (design D3); verify with component tests that each exposes its result as text or an aria-label

## 2. Navigation and filter chips

- [x] 2.1 Rename the rail entries and routes to Session `/session`, Matchups `/matchups`, Rank journey `/journey`, Calendar `/calendar`, with redirects from the old paths; verify by navigating to each old path in the dev server and landing on the new screen
- [x] 2.2 Map saved `nav.last_screen` values from old names to new on load (desktop-shell "Saved screen survives the rename"); verify with a test that a settings object holding `analytics` opens Matchups with its saved filters
- [x] 2.3 Build `FilterChips` (a chip per filter, each opening a popover with today's controls) reusing `FilterState` and `toApiFilters`; replace `ScreenLayout`'s side panel with it; verify by porting the existing FilterPanel tests to chips and confirming they pass
- [x] 2.4 Update the README's screen descriptions; verify the names in the README match the rail

## 3. Session screen

- [x] 3.1 Build the headline card: current value, delta, and a sparkline from `/api/points` since the session start; verify with tests for the 1600 -> 1619 scenario and the no-matches scenario
- [x] 3.2 Build the session set strip from `/api/battles` mode `sets` since the session start, with shape and label cues; verify with a test for won, won, lost, won -> 3-1, 75%
- [x] 3.3 Implement momentum (design D7) as a pure function with a label component; verify with unit tests for On a roll, Tilting, Steady and Warming up, including the evidence text
- [x] 3.4 Build the current-matchup card and the opponent scouting card (record, mains with MR and peak, play-count bar, name toggle); verify with a test using a cached opponent profile (6 - 3, INGRID 1718 peak 1740) and with names hidden
- [x] 3.5 Move the remaining Monitor panels (last 100, vs all, battle history with streaks, ranking, averages, Drive/SA gauges) below the fold in the Midnight style; verify against the "Full monitor statistics remain available" scenario using the imported data

## 4. Matchups screen

- [x] 4.1 Implement the heat-grid color scale (design D4) as a pure function; verify with unit tests: 50% maps to neutral, below 50% toward loss, above toward win, opacity rises with match count, and text color keeps 4.5:1 contrast
- [x] 4.2 Build the heat grid from `/api/winrates/matchups` (played characters only, ordered by matches, empty cells marked, "show all" chip); verify with a test that AKUMA/JP shows 67 and that unplayed pairs show "--"
- [x] 4.3 Build the drill-down card and the cell-to-battle-log filter, with clearing; verify with a test that selecting a cell narrows the log and clearing restores it
- [x] 4.4 Restyle the battle log and the breakdown tabs (characters, league, trend, hour, detailed) under the grid; verify that Phase 13 Ranked still shows 707 battles / 50.07% and 322 sets / 52.24% with the imported data

## 5. Rank journey screen

- [x] 5.1 Write `theme/leagues.ts` with the LP tier thresholds (design D8, confirmed from recorded league ranks); verify with unit tests that 18,920 maps to Platinum 5, 19,263 to Diamond 1 and 25,000 to Master
- [x] 5.2 Build the banded line chart (league bands for LP, 100-MR bands for MR) with best/low markers and hover details; verify with ARJUN Phase 13 that the markers read 19,448 and 18,920 and the Platinum 5 / Diamond 1 bands are labeled
- [x] 5.3 Shade win streaks of 4+ with labels (computed from the series in time order); verify with unit tests for a 5-win streak and for no streaks
- [x] 5.4 Restyle the headline stats and the per-opponent-character counts; verify ARJUN Phase 13 shows 46 matches, 43.48%, current 19,263, change +263

## 6. Calendar screen

- [x] 6.1 Build the phase timeline picker (newest first, current selected); verify with a test that picking Phase 12 switches every panel
- [x] 6.2 Build the day heatmap for the phase from `/api/winrates/trend` (weeks by weekdays, D4 colors, empty days, hover details); verify with a test for a 9-match 6-3 day and a rest day
- [x] 6.3 Build the hour-of-day strip from `/api/winrates/hour` with hover win rates; verify with a test that the tallest bars match the hours with the most matches
- [x] 6.4 Restyle the phase totals and the end-of-phase snapshot table; verify that Phase 10 shows its imported snapshot and that an open phase shows the "recorded when this phase ends" note

## 7. Integration

- [x] 7.1 Visual pass at 1600x1000 against the real imported data: each screen's headline is visible without scrolling and nothing overlaps; record screenshots in `docs/screens/`
- [x] 7.2 "Nothing missing" pass: tick every LPP6 statistic listed in `docs/cutover-checklist.md` against the new screens
- [ ] 7.3 Rebuild the packaged app with `scripts/build.ps1` and launch it on the real data folder; verify all four screens load and the Session screen updates after a sync

## Workflow follow-up

- Archive `recreate-lpp6-tracker` first, then this change (its spec deltas modify capabilities that change introduces).
