# Design

## Context

See proposal.md for the motivation. Current state after `recreate-lpp6-tracker`:

- The frontend is React + TypeScript with MUI 9, Recharts and TanStack Query. The theme is MUI's dark mode with a handful of LPP6-like colors in `frontend/src/theme.ts`.
- There are four screens (`Monitor`, `Analytics`, `Points`, `Seasons`). Each sits in a `ScreenLayout` with a 230px collapsible side panel holding its filters (`FilterPanel`).
- The backend already provides everything the new screens need:
  - `/api/monitor` for the session, last-100, matchup, opponent, ranking and battle stats.
  - `/api/battles` for the battle log in all three modes.
  - `/api/winrates/{characters,league,trend,hour,matchups}`, where `matchups.pairs` is exactly the heat grid's data and `trend` gives per-day records.
  - `/api/points` for the series, min/max/avg and per-character counts.
  - `/api/seasons` and `/api/seasons/{id}`.
- Saved filters live in `settings.filters.<screen>`, and the last screen in `settings.nav.last_screen`.

## Goals / Non-Goals

**Goals:**
- One theme definition that every screen and chart reads. No hex values in screen code.
- Each screen opens with a headline: the main picture or number visible without scrolling at 1600x1000.
- Keep every statistic the LPP6-style screens show today, at most one click away.
- Readability: text and data marks meet WCAG AA contrast on Midnight surfaces, and win/loss is never conveyed by color alone.

**Non-Goals:**
- Changing statistics definitions (win rate, sets, streaks and placeholders stay as specified in `recreate-lpp6-tracker`).
- Light mode or theme switching. The tokens make a later light theme possible, but none ships now.
- Animation beyond short state transitions.

## Decisions

### D1. Design tokens in one module, MUI theme derived from them
`frontend/src/theme/tokens.ts` exports the Midnight palette by role, not by hue:

| Role | Value | Use |
|---|---|---|
| `bg.page` | `#0d1220` | App canvas |
| `bg.card` | `#141b2e` | Cards and panels |
| `bg.raised` | `#1a2238` | Hover, selected row, empty heat cell |
| `border` / `borderStrong` | `#24304a` / `#3a4870` | Hairlines, focus/selected |
| `text.primary` / `secondary` / `muted` | `#dbe4f5` / `#9aa8c7` / `#7f8db0` | Text hierarchy |
| `win` / `accent` | `#4f8cff` | Wins, primary actions, selection |
| `loss` | `#e2647a` | Losses |
| `gain` / `live` | `#4fd1a5` | Positive deltas, live-sync status |
| `draw` | `#8a94ad` | Draws, neutral |
| `warn` | `#f2b75b` | Session expired, offline |

`theme/index.ts` builds the MUI theme (palette, typography, component overrides) from these tokens, and `theme/chart.ts` exposes the same values for Recharts and SVG. Screens import roles (`tokens.win`), never hex values.
- *Alternative:* CSS variables only. Rejected for now because MUI's `sx` and Recharts both want JS values. The module can also emit CSS variables later if needed.

### D2. Numeric typography
Numbers that update live (LP, MR, records, percentages, ranks) use a tabular monospaced stack (`"JetBrains Mono", "Cascadia Mono", Consolas, monospace`) through a `<Num>` component, so digits don't shift width as values change. Body text keeps the system sans stack. No web fonts are bundled. Cascadia Mono and Consolas ship with Windows.

### D3. Win/loss encoding
Color always comes with a second cue: WIN/LOSE/DRAW text, an icon, or a shape (filled square for a win, hollow for a loss in the set strip). Heat-grid cells print their percentage. This keeps every view readable for color-blind users.

### D4. Heat-grid color scale
Win rate maps onto a diverging scale with 50% at the neutral `bg.raised`: toward `loss` below 50% and toward `win` above. Opacity scales with the match count (logarithmic, capped at 30 matches), so a 100% from 1 game looks faint and a 60% from 40 games looks solid. Cells with no matches show "--". The percentage text uses `text.primary` on any fill whose computed contrast is at least 4.5:1, and `bg.page` otherwise.

### D5. Navigation and filters
The left rail keeps its icons: Session (bolt), Matchups (grid), Rank journey (trending-up), Calendar (calendar). `ScreenLayout`'s side panel is replaced by a `FilterChips` bar under each screen's title. Each chip opens a small popover with the same controls `FilterPanel` has today, reusing `FilterState` and `toApiFilters` so saved filters and API calls stay unchanged.
- Session's controls (LP/MR, battle type, session start, opponent-name toggle) become chips as well.
- Old saved `nav.last_screen` values (`monitor`, `analytics`, `points`, `seasons`) map to the new routes (`session`, `matchups`, `journey`, `calendar`). The old URLs redirect.

### D6. Screen compositions
- **Session** (`/session`): headline card (current value with `<Num>`, delta, and a sparkline of the selected point type since the session started, from `/api/points` with `date_from = session_start`). Below it, a row of three: the session set strip (from `/api/battles` mode `sets` since session start), momentum, and the current matchup. Then the opponent scouting card (record, mains with MR and peak, play-count bar). The remaining LPP6 Monitor panels follow below the fold: last 100, vs all, battle history list, ranking, averages, and drive/SA gauges.
- **Matchups** (`/matchups`): heat grid (`/api/winrates/matchups`) with rows = my characters played and columns = opponent characters faced, both ordered by match count. A drill-down card for the selected cell shows the record, sets and the last 10 matches. Selecting a cell narrows the battle log below. Tabs for the existing breakdowns (by character, league, trend, hour, detailed) stay under the log.
- **Rank journey** (`/journey`): headline with current value, change, best and low with dates, and matches with win rate. A banded line chart: league bands drawn as horizontal background areas from an LP threshold table (MR mode uses 100-MR bands instead), best and low as markers, and win streaks of 4 or more shaded. Per-opponent-character counts below.
- **Calendar** (`/calendar`): a phase timeline (chips, current phase first). A day heatmap for the phase (`/api/winrates/trend` filtered to the phase), as weeks by columns and weekdays by rows; color = win rate on the D4 scale, opacity = matches. An hour-of-day strip (`/api/winrates/hour`). A totals card, plus the end-of-phase snapshot table when the phase is closed.

### D7. Momentum
Momentum is derived on the client from the session's results in time order:
- **On a roll:** the current win streak is 3 or more, or the last 5 matches have at least 4 wins.
- **Tilting:** the current losing streak is 3 or more, or the last 5 matches have at least 4 losses.
- **Steady:** anything else.

With fewer than 3 session matches it shows "Warming up". The label always includes the evidence ("3 wins in a row"), so it is explainable rather than a mystery score.

### D8. League thresholds
LP league boundaries are a static table in the frontend (`theme/leagues.ts`), with 5 tiers per league. Rookie starts at 0 (+200 per tier), Iron at 1,000 (+400), Bronze at 3,000 (+400), Silver at 5,000 (+800), Gold at 9,000 (+800), Platinum at 13,000 (+1,200) and Diamond at 19,000 (+1,200), then Master at 25,000. These were confirmed against the league rank Buckler recorded for each player in the 7,710 imported matches; for example, rank 31 (Diamond 1) spans 19,000-20,170 in the data. This is reference data like the character list. When Capcom changes it, one file changes. Values between the listed thresholds belong to the lower band.

## Risks / Trade-offs

- [The heat grid gets sparse with many characters] → Show only characters with at least one match in the filtered range, with a "show all" chip to see the rest.
- [The redesign hides something a user relied on in LPP6's layout] → D6 keeps every Monitor statistic on the Session screen below the fold, and the cutover checklist gains a "nothing missing" pass.
- [Contrast of rose and blue fills on navy] → Token values are checked with a contrast test (task list), and D3 means color is never the only cue.
- [Wrong LP league thresholds] → They are isolated in one file, and the chart labels bands so a mistake is visible immediately.

## Migration Plan

This is a frontend-only release. Settings migrate in place through D5's name mapping. Rollback means reverting the frontend build, since the data store is untouched.
