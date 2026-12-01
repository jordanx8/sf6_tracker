# Proposal

## Why

The app has no icon of its own (the exe, window and taskbar show the generic Python/pywebview icon), and the Midnight navy palette doesn't give the app a distinct identity. During exploration the user settled on a higher-contrast "Versus" palette (electric blue against red on near-black) and a simple win-rate ring icon as a placeholder until final artwork exists.

## What Changes

- Replace the Midnight palette with the **Versus** palette: near-black surfaces, electric blue for you/wins/accent, red for opponents/losses, green for gains and live state, with the existing contrast rules still met.
- Introduce the **"blue is you, red is them"** rule: opponent names, the opponent scouting card border, the opponent's side of the overall record, and the losing end of the matchup heat grid use the opponent color; your side uses the you color.
- Add an **app icon**: a win-rate ring (blue arc for wins over a red remainder) on a charcoal rounded tile, drawn from one source so it stays legible from 16 px to 256 px.
- Show the icon on the executable, the window title bar and taskbar, the development browser tab (favicon), and at the top of the left navigation rail.
- Charts (league bands, series colors) are re-derived from the Versus roles.
- Not included: the fist-and-chart artwork, the neon recolor, and the Neon Midnight palette explored earlier.

## Capabilities

### New Capabilities
- `app-icon`: the app's icon artwork, the sizes it is produced at, and every place it appears.

### Modified Capabilities
- `ui-theme`: "Midnight color roles" becomes "Versus color roles", adding the you/opponent role pairing.
- `desktop-shell`: "Navigation shell" names the Versus theme instead of Midnight and shows the app icon at the top of the rail.

## Impact

- Frontend: `frontend/src/theme/tokens.ts`, `theme/index.ts`, `theme/chart.ts`, `lib/heat.ts`, the screens and components that show opponent names and the overall record, `App.tsx` (rail), `index.html` (favicon), and the token contrast tests in `lib/logic.test.ts`.
- Packaging: a new icon source and generated `.ico` under `packaging/` (or `assets/`), passed to PyInstaller in `packaging/sf6_tracker.spec`; the pywebview window uses the same icon.
- Build tooling: a small script that renders the `.ico` from the source drawing (development-time only; no new runtime dependency).
- Docs: README screenshots will show the new palette and should be refreshed.
- No data, API or sync behavior changes.
