# Tasks

## 1. Versus palette

- [x] 1.1 Update `frontend/src/theme/tokens.ts` to the Versus values (design D1), adding the `you`, `them` and `highlight` roles. Rename the "Midnight tokens" test block in `lib/logic.test.ts` to "Versus tokens" and extend it to the new roles. Verify with `npm test`: every text tier passes 4.5:1 on page, card and raised.
- [x] 1.2 Replace the raw hex in `frontend/src/theme/chart.ts` with token-derived band fills and the series order from design D3. Add a test that every series color is at least 3:1 against the chart background, and verify it with `npm test`.
- [x] 1.3 Update the Midnight wording in the `theme/index.ts` and `tokens.ts` comments to Versus, and verify with `grep -ri midnight frontend/src`, which should find no matches.

## 2. Blue is you, red is them

- [x] 2.1 Color opponent names with `tokens.them` in the battle history and the opponent lookup. Verify on the Session screen that names show red.
- [x] 2.2 Outline the opponent scouting card in `tokens.them`. Verify the border with a component test in `components/ui.test.tsx`.
- [x] 2.3 Show the overall record as your wins in `you` and the opponent's wins in `them`, keeping the numbers. Verify on the Session screen.
- [x] 2.4 Change `lib/heat.ts` to lean from `you` to `them` at the existing 0.6 maximum. Update its unit test so the cell number stays at 4.5:1 or better at full lean, and verify with `npm test`.

## 3. App icon

- [x] 3.1 Add `packaging/icon/icon.svg` with the ring geometry from design D4. Verify it by opening it in a browser.
- [x] 3.2 Add `scripts/make_icon.py`, which uses Pillow to draw each size (16 to 256 px) and writes `packaging/icon/sf6_tracker.ico` and `frontend/public/favicon.png`. Add Pillow to the backend `dev` extras and document the command in `docs/development.md`. Verify by running the script and checking that the `.ico` holds all 9 sizes.
- [x] 3.3 Pass `icon=` the `.ico` in `packaging/sf6_tracker.spec`, then build with `scripts/build.ps1`. Verify that the exe, the window title bar and the taskbar show the ring. If the window icon is missing, set it from the bundled `.ico` (design risk 1).
- [x] 3.4 Add the favicon link to `frontend/index.html`. Verify that the dev server's browser tab shows the ring.
- [x] 3.5 Render the icon at the top of the left rail in `App.tsx`, with the accessible name "SF6 Tracker". Verify with a component test that finds the image by its name.

## 4. Integration

- [x] 4.1 Run the frontend tests, the backend tests and a full `scripts/build.ps1`. Verify that all pass and that the packaged app opens with the Versus palette and icon on every screen.
- [x] 4.2 Retake the README screenshots in `docs/images/`, anonymized as before. Verify that the README shows the new palette and that no real names appear.

## Workflow follow-up

- Archive the change after review, syncing `ui-theme`, `desktop-shell` and the new `app-icon` spec.
- Cut a release (for example v0.3.0) so the packaged app carries the icon.
