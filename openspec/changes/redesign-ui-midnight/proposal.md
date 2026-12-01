# Proposal

## Why

The first version recreated LPP6's screens closely, as a dense dashboard grid with tall filter panels and mostly tables. That was the right call for proving the data matched, and it has been proved. Now that it is, the app should look and work like its own product. Each screen should lead with the one picture that answers its question, under a single, calm night theme that suits long sessions.

## What Changes

- **Midnight theme** across the whole app: deep navy surfaces, blue for wins and the primary accent, teal for gains and live status, soft rose for losses, and monospaced figures for numbers. It replaces the stock MUI dark palette.
- **Session** screen (replaces "Monitor"): a headline with current LP/MR, the session change and a sparkline of the session; a strip of tonight's sets; a momentum indicator; the current matchup; and an opponent "scouting card". Every Monitor statistic stays available.
- **Matchups** screen (replaces "Analytics"): a heat grid of my characters against opponent characters with click-to-drill-down, then the full battle log and the existing win-rate breakdowns.
- **Rank journey** screen (replaces "Points"): the LP or MR line drawn over league bands, with best and low points marked and win streaks shaded, plus the existing counts by opponent character.
- **Calendar** screen (replaces "Season History"): a phase timeline picker, a heatmap of days played (color = win rate), an hour-of-day strip, the phase totals and the end-of-phase league snapshot.
- **Navigation:** the left icon rail stays. Each screen's filters move from a tall collapsible side panel to a compact row of chips at the top. **BREAKING** (UI only): screen names and the location of the filters change.
- No change to data, sync or the LPP6 import. The redesign uses the existing API, plus small read-only additions where a screen needs a figure in a new shape.

Out of scope: the OBS overlay, new statistics beyond those listed above, light mode, and per-user theme customization.

## Capabilities

### New Capabilities

- `ui-theme`: The app-wide visual language: the Midnight color roles (surfaces, win/loss/gain/live), numeric typography, contrast requirements, and how charts and states use them.

### Modified Capabilities

These capabilities are introduced by the in-flight change `recreate-lpp6-tracker`. This change adds to them, so it must be archived after that change.

- `desktop-shell`: The navigation shell changes: renamed screens, filter chips instead of a side panel, and the Midnight theme.
- `live-monitor`: Adds the session headline with a trend sparkline, the session set strip, the momentum indicator and the opponent scouting card.
- `battle-analytics`: Adds the matchup heat grid and matchup drill-down.
- `point-history`: Adds league bands, best/low markers and streak highlighting on the progression chart.
- `season-history`: Adds the play-calendar heatmap, the hour-of-day distribution and the phase timeline picker.

## Impact

- **Frontend:** a new theme module (design tokens and the MUI theme built from them), four rewritten screen components, a shared chip-filter bar, new chart components (heat grid, banded line, calendar heatmap), and updated component tests.
- **Backend:** little or none. Possible read-only additions: per-day records over a date range for the calendar (the daily trend endpoint already provides them) and an LP-to-league threshold table.
- **Persisted settings:** saved per-screen filters keep working. The saved last screen maps old screen names to new ones.
- **Ordering dependency:** archive `recreate-lpp6-tracker` first, then this change.
