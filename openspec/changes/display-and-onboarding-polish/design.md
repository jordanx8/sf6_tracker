# Design

## Context

- **Time and date formatting** lives in `frontend/src/lib/format.ts`. It hard-codes `en-US`: `timeOnly` forces a 24-hour clock while `dateTime` uses the US 12-hour default. `Calendar.tsx`, `Journey.tsx` and `analyticsTabs.tsx` also call `toLocale*String('en-US', …)` directly.
- **The backend already uses local time.** Its day and hour grouping (`stats/winrates.py`) works in the machine's local time zone.
- **Colors** come from a `tokens` constant imported directly in 13 files (about 150 uses). `lib/heat.ts` and `theme/chart.ts` compute colors from it with `mix` and `contrastRatio`.
- **Peak MR:**
  - Buckler's act API (`client.act_data`) already returns per-phase "highest" MR, but it's only fetched for opponents.
  - Phase snapshots (`season_snapshot`) hold final LP/MR/rank only.
  - Stored matches carry `player1_master_rating`.
- **First-run import:** `App.tsx` opens `ImportDialog` when `meta.battle_count === 0`, and Settings already has "Import from LPP6...".

## Goals / Non-Goals

**Goals:**
- One formatter for every time and date, driven by the user's Windows settings.
- A peak MR that's correct when Buckler has it and still useful offline.
- Two themes that both pass the existing contrast rules, switchable without reload.
- No surprise dialogs on first launch.

**Non-Goals:**
- Changing time zones or showing UTC. Local time stays the only zone.
- Peak LP (MR only, as asked).
- A theme editor or more than two palettes.
- Changing how the import itself works.

## Decisions

### D1. Read the format from Windows, not the browser engine

**Why not the browser:** WebView2 (Chromium) formats by the UI language's defaults and ignores Windows Region overrides such as a 24-hour clock on English (US). So relying on `Intl` with the default locale wouldn't honour the user's setting.

**What the backend reads** at startup, from `HKCU\Control Panel\International`, with `GetUserDefaultLocaleName` for the locale:
- `LocaleName`
- `sShortTime`, for example `HH:mm` or `h:mm tt`
- `sShortDate`, for example `M/d/yyyy` or `dd/MM/yyyy`
- `iTime` (0 means 12-hour, 1 means 24-hour)

These go into `/api/meta` as `time_format: {locale, hour12, short_time, short_date}`.

**The frontend formatter:**
- `lib/format.ts` builds one formatter from it: `Intl.DateTimeFormat(locale, { hour12 })`.
- The date order (day, month, year) follows the `sShortDate` pattern.
- It keeps the current output shapes: date and time; time only; month and day; and a long date for phase ranges.
- A dev browser without `/api/meta` data falls back to `navigator.language` and the engine's own defaults.

**Applying it everywhere:**
- Every `toLocale*String('en-US', …)` call and `timeOnly`/`dateTime` route through it. A test fails if `'en-US'` appears in a screen or component.
- The hour-of-day axis uses the same clock style: "7 PM" or "19:00".

**Alternatives:**
- **Hard-coding a 12/24 toggle in Settings:** rejected. The user asked for the system setting, and it would duplicate Windows.
- **Running `Get-Culture` through PowerShell:** rejected. It's slow at startup, and the registry is the same source.

### D2. Peak MR: Buckler first, matches as fallback

**Storage:** a new migration `002_phase_peak.sql` adds `phase_peak(season_id, character_id, peak_mr, source CHECK IN ('buckler','matches'), captured_at, PRIMARY KEY(season_id, character_id))`.

**Sync:**
- It calls `act_data(me, season)` for the current phase at most every 10 minutes, and once per closed phase (current and previous on first run; older phases once each, best effort).
- It upserts the `highest` values with source `buckler`.
- A closed phase's Buckler peak is never overwritten.

**Reading a peak** (`stats.peaks.phase_peak(conn, season, character)`):
1. Use the Buckler row if present.
2. Otherwise use `MAX(player1_master_rating)` over the user's stored matches for that phase and character, ignoring placeholder values (0), with source `matches`.
3. For the current phase, raise the result to the current MR if the user is above it right now. Buckler's highest can lag a match behind, and the peak must never read below the current MR.

**Where it shows:**
- **Session headline:** "Peak this phase 1,642" for the selected character, shown when the toggle is on MR or on LP.
- **Calendar final league results:** a Peak MR column.
- A value with source `matches` carries a small "from matches" note (tooltip: "Buckler didn't report a peak for this phase; this is the highest MR in your stored matches.").

**Alternatives:**
- **Matches only:** rejected. It can read slightly below the real peak, because stored MR is the pre-match value.
- **Buckler only:** rejected. Old phases and offline use would show nothing.

### D3. Switchable palettes

**Two palettes in `theme/tokens.ts`:**
- `night`: today's Versus values.
- `day`:

  | Role | Value |
  |---|---|
  | Page | `#f6f7fb` |
  | Card | `#ffffff` |
  | Raised | `#eef0f6` |
  | Rail | `#eceef4` |
  | Border | `#d9dce6` |
  | Border strong | `#b9bdcc` |
  | Text primary | `#12141b` |
  | Text secondary | `#454a5a` |
  | Text muted | `#5f6577` |
  | You, win, accent | `#1a63d6` |
  | Them, loss | `#cf1f3a` |
  | Gain, live | `#167a3e` |
  | Draw | `#666a7a` |
  | Warn | `#946000` |
  | Highlight | `#0b6f99` |

  The exact values are tuned during implementation until the token contrast tests pass for both palettes.

**Making screens follow the active palette:**
- `tokens` becomes the active palette, read through a small `useTokens()` hook and a `ThemeMode` context.
- Screens switch from the module constant to the hook (a mechanical change across the 13 files).
- `heat.ts`, `chart.ts`, `resultColor` and `deltaColor` take the palette as a parameter, so their tests run against both.
- The MUI theme is built per mode (`palette.mode` light or dark).

**Alternative:** CSS variables. Rejected, because `heat.ts` and the contrast helpers need real hex values in JavaScript, and a hook keeps a single source.

### D4. Theme setting and Match Windows

- **Setting:** `settings.ui.theme` takes `system` (default), `night` or `day`.
- **Match Windows:** `system` follows `matchMedia('(prefers-color-scheme: dark)')`, which WebView2 reports from the Windows app mode, and listens for changes so it switches live.
- **Settings dialog:** a "Theme" select with the options Match Windows, Night and Day.
- **Window frame:** the native title bar is left as Windows draws it.

### D5. No first-run import

- `App.tsx` stops opening `ImportDialog` on an empty store.
- **Empty states:** when `meta.battle_count === 0`, Session, Matchups, Rank journey and Calendar show "No matches yet. Play a ranked match, or import your LPP6 history from Settings." The word Settings is a button that opens Settings.
- **Unchanged:** the import, its Desktop auto-detection, and the command-line `import-lpp6`.

## Risks / Trade-offs

- **Registry formats WebView2 can't express:** some Windows short-time patterns (for example a custom separator) have no `Intl` equivalent. We honour the clock style, order and locale, and accept the locale's own separators.
- **Buckler highest-MR coverage:** its shape or availability for old phases may vary. A missing or unparseable response falls back to matches, and the source is always shown.
- **Hook migration misses a spot:** a screen still using the constant would keep night colors in day mode. A test fails if any screen or component imports `tokens` directly.
- **Light palette readability:** heat-grid cells and chart lines in day mode get their own contrast tests, the same 4.5:1 for text and 3:1 for marks.
