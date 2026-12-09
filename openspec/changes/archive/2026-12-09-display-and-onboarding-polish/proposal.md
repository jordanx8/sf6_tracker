# Proposal

## Why

Four rough edges came up in daily use:
- **Times:** they mix a forced 24-hour clock with a forced US 12-hour format, ignoring the user's Windows settings.
- **Peak MR:** the app never shows your peak MR for a phase. Peak is often the number players care about most for a season.
- **Theme:** the app is always dark, even on a light Windows desktop.
- **Import pop-up:** the LPP6 import opens by itself on first launch, which is confusing for anyone who never used LPP6.

## What Changes

- **Times follow Windows:**
  - Every time and date in the app uses the user's Windows regional format: 12- or 24-hour clock, date order and separators. Times are in local time, as today.
  - The hour-of-day chart's labels follow the same clock style.
- **Peak MR for the phase:**
  - The Session screen shows the user's peak MR this phase for the character being played, next to the current value.
  - The Calendar's final league results gain a Peak MR column.
  - The value comes from Buckler's highest-MR data when available, otherwise from the highest MR in the user's stored matches that phase, marked as such.
- **Day and night themes:**
  - A new Theme setting: Match Windows (default), Night (today's Versus look) or Day.
  - Match Windows follows the Windows light/dark setting live.
  - Day mode uses darker you/opponent colors so text stays readable on light surfaces.
- **Import only from Settings:**
  - **BREAKING (spec):** the app no longer opens the LPP6 import by itself on first launch.
  - The import stays in Settings and on the command line.
  - Screens with no matches say how to import.

## Capabilities

### New Capabilities
- `time-format`: how times and dates are formatted from the user's Windows regional settings, everywhere in the app.

### Modified Capabilities
- `ui-theme`: "Versus color roles" gains a Day variant and the theme setting; contrast rules apply to both themes.
- `desktop-shell`: preferences include the theme; the navigation shell uses the chosen theme.
- `live-monitor`: the Session headline shows the phase peak MR.
- `season-history`: closed-phase results include each character's peak MR.
- `legacy-data-migration`: the import is offered from Settings only, no first-run prompt.

## Impact

- **Backend:**
  - `desktop.py` and `server.py`: read the Windows time and date format and the locale, and expose them in `/api/meta`.
  - Sync fetches the user's own highest-MR data per phase, stored in a new `phase_peak` table (new migration).
  - `stats/seasons.py` and the monitor stats add the peak MR.
- **Frontend:**
  - `lib/format.ts`: one locale-aware formatter.
  - `theme/` becomes switchable between two palettes. Screens read colors through it.
  - `heat.ts` and `chart.ts` derive from the active palette.
  - Settings gains Theme.
  - `App.tsx` drops the first-run import.
  - Empty states mention the import.
- **Tests:** formatter, palettes and contrast per theme, peak fallback, first-run behaviour.
- **No new dependencies.**
