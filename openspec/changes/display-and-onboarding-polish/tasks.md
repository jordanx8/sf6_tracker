# Tasks

## 1. Times follow Windows

- [x] 1.1 Add a backend reader for `HKCU\Control Panel\International` (`LocaleName`, `sShortTime`, `sShortDate`, `iTime`) with a safe fallback when values are missing or the platform isn't Windows, and expose `time_format` in `/api/meta`. Verify with unit tests for 12-hour, 24-hour, day-first and missing-values cases, and regenerate the API types with `npm run gen:api`.
- [x] 1.2 Rebuild `lib/format.ts` around one formatter created from `time_format`, falling back to `navigator.language`. It provides date and time, time only, month and day, long date and hour label. Verify with unit tests: `HH:mm` gives 19:38, `h:mm tt` gives 7:38 PM, and `dd/MM/yyyy` gives 30/11/2026.
- [x] 1.3 Route every time and date through it: the status line, battle history, the battle log grid, Journey tooltips and axis, Calendar labels and the hour-of-day chart. Add a test that fails when `'en-US'` or `hour12:` appears in a screen or component. Verify with `npm test` and by checking the app with Windows set to 24-hour, then 12-hour.

## 2. Phase peak MR

- [x] 2.1 Add migration `002_phase_peak.sql` with the `phase_peak` table (design D2). Verify with a migration test on a copy of a 0.3.0 database: it upgrades cleanly and existing data is untouched.
- [x] 2.2 Fetch your own highest-MR data in sync: the current phase at most every 10 minutes, and each closed phase once. Store it with source `buckler` and never overwrite a closed phase. Verify with sync tests using recorded act responses, including a missing or malformed `highest` payload.
- [x] 2.3 Add `stats.peaks.phase_peak`, which uses Buckler first, then the highest MR in stored matches (ignoring placeholder 0), and raises the current phase's peak to the current MR. Verify with unit tests for each path.
- [x] 2.4 Show "Peak this phase" in the Session headline for the selected character, with the "from matches" note and tooltip when it applies. Verify with a component test and on the Session screen.
- [x] 2.5 Add the Peak MR column to the Calendar's final league results, using the same source rules. Verify with an API test for `phase_detail` and in the Calendar for an imported phase.

## 3. Day and night themes

- [x] 3.1 Split `theme/tokens.ts` into `night` (current values) and `day` palettes (design D3). Run the token contrast tests against both, tuning the day values until text is at least 4.5:1 and marks at least 3:1, and verify with `npm test`.
- [x] 3.2 Add the `ThemeMode` context and `useTokens()`. Build the MUI theme per mode, and pass the palette into `heat.ts`, `chart.ts`, `resultColor` and `deltaColor`. Verify that heat and chart tests run for both palettes.
- [x] 3.3 Move the screens and components from the `tokens` constant to `useTokens()`. Add a test that fails if a screen or component imports `tokens` directly, and verify with `npm test`.
- [x] 3.4 Add `ui.theme` (`system`, `night` or `day`, default `system`) to the backend settings, with validation, and a Theme select in Settings. In `system`, follow `prefers-color-scheme` live. Verify with a settings test, a component test that switches the theme without a reload, and by toggling Windows' app mode with the app open.
- [x] 3.5 Check every screen in Day and Night in the browser, including the heat grid, charts, dialogs and update banner. Fix any surface that keeps the wrong palette.

## 4. Import only from Settings

- [x] 4.1 Remove the first-run import trigger from `App.tsx`. Verify with a test that an empty store opens no dialog.
- [x] 4.2 Add the empty-store message, with a Settings button, to Session, Matchups, Rank journey and Calendar. Verify with a component test that the button opens Settings.

## 5. Integration and docs

- [x] 5.1 Run the frontend and backend tests and a full `scripts\build.ps1`. Then check the packaged app with a fresh data folder: no import pop-up, it follows the Windows theme, and it uses the Windows clock style.
- [x] 5.2 Update the README (theme setting, where import lives, peak MR) and retake the screenshots in Night, anonymized as before. Add the changes to `CHANGELOG.md` under Unreleased, and verify that no real names appear.

## Workflow follow-up

- Archive the change after review, syncing `ui-theme`, `desktop-shell`, `live-monitor`, `season-history`, `legacy-data-migration` and the new `time-format` spec.
