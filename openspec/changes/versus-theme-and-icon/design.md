# Design

## Context

All colors come from `frontend/src/theme/tokens.ts`; the MUI theme (`theme/index.ts`) and chart colors (`theme/chart.ts`) derive from it, apart from a few raw hex values in `chart.ts` (league band fills, series list). Token contrast is asserted in `lib/logic.test.ts` ("Midnight tokens"). The packaged exe has no icon set in `packaging/sf6_tracker.spec`, and `frontend/index.html` has no favicon.

## Goals / Non-Goals

**Goals:**
- Swap the palette by changing token values, keeping the role names screens already use.
- Add the opponent role and apply it where the UI shows "them".
- One icon source that produces every size and placement.

**Non-Goals:**
- Final icon artwork. The ring is a placeholder; replacing the drawing later must not need code changes beyond the source file and regenerating.
- A theme switcher or light mode. Versus replaces Midnight outright.
- Layout or typography changes.

## Decisions

### D1. Versus token values

| Token | Midnight | Versus |
|---|---|---|
| `bg.page` | `#0d1220` | `#08090d` |
| `bg.card` | `#141b2e` | `#13141a` |
| `bg.raised` | `#1a2238` | `#1c1e26` |
| `bg.rail` | `#0a0f1b` | `#0c0d12` |
| `border` / `borderStrong` | `#24304a` / `#3a4870` | `#262833` / `#33364a` |
| `text.primary/secondary/muted` | `#dbe4f5` / `#9aa8c7` / `#7f8db0` | `#eef1f8` / `#a7adbd` / `#80879a` |
| `accent`, `win`, `you` (new) | `#4f8cff` | `#3d8bff` |
| `loss`, `them` (new) | `#e2647a` | `#ff4057` |
| `gain`, `live` | `#4fd1a5` | `#4ade80` |
| `draw` | `#8a94ad` | `#8a8f9e` |
| `warn` | `#f2b75b` | `#ffc857` |
| `highlight` (new) | none | `#94dbfb` |

The input-type colors (`input.modern`, `input.classic`) keep their hues. The lowest text contrast is muted text on `bg.raised` at about 4.6:1, which meets the existing 4.5:1 rule. The test block is renamed to "Versus tokens" and extended to cover the new roles.

`you`/`them` are separate names from `win`/`loss` even though the values match. "Your wins" and "you" share a color by choice, and keeping the roles separate lets either change later without touching screens.

### D2. Where "them" applies

- Opponent names in the battle log, the Session history and the opponent lookup: `them`.
- The opponent scouting card: a `them` border on the card.
- The overall record: your wins in `you`, the opponent's wins in `them`.
- The matchup heat grid: lean runs from `you` (favorable) to `them` (unfavorable), at the existing 0.6 maximum fill intensity, still printing the number in every cell.
- Negative deltas keep the `loss` color, and positive deltas keep `gain`.

### D3. Charts

`chart.ts` stops holding raw hex where a token exists. The league band fills become two near-black steps derived from `bg.card` and `bg.raised`. The series list starts with `you`, then `them`, `warn`, `gain`, `highlight`, `input.modern` and `draw`. Lines and markers must stay at 3:1 or better against the chart background, and the test checks this.

### D4. Icon source and generation

- The source is `packaging/icon/icon.svg` (128-unit viewBox):
  - a `#13141a` rounded square (rx 28) with a `#262833` stroke
  - a red ring (`#ff4057`, r 34, stroke width 16)
  - a blue arc on top (`#3d8bff`, same radius, `stroke-dasharray="139 214"`, rotated −90° so it starts at 12 o'clock)
- `scripts/make_icon.py` draws the same geometry with Pillow at 16, 20, 24, 32, 40, 48, 64, 128 and 256 px. Each size is drawn directly, not downscaled from 256, so small sizes stay crisp. It writes:
  - `packaging/icon/sf6_tracker.ico`, which bundles all of those sizes
  - `frontend/public/favicon.png`, at 64 px
- The generated files are committed, so normal builds and the release workflow need no extra dependency. Pillow is a development dependency only, used when the artwork changes.
- Alternative considered: rasterizing the SVG with cairosvg or Inkscape. Rejected because it adds a native dependency on Windows for a drawing simple enough to repeat in about 20 lines.

### D5. Placements

- **Exe:** `icon=` in `packaging/sf6_tracker.spec`.
- **Window and taskbar:** pywebview's WinForms backend uses the executable's icon for the form in a packaged build. In development (running from Python) the window may still show the Python icon, which is acceptable.
- **Favicon:** `<link rel="icon" href="/favicon.png">` in `frontend/index.html`.
- **Rail:** the SVG imported as a React asset and rendered at 28 px at the top of the left rail, above the screen entries, with alt text "SF6 Tracker".

## Risks / Trade-offs

- [Window icon may not follow the exe icon in every pywebview version] → Verify in the packaged build; if missing, set the form icon explicitly from the bundled `.ico` after the window is created.
- [Brighter red reads as "error"] → Errors already carry text in the status line; red here always comes with a name, number or label (existing "never color alone" rule).
- [Windows icon cache shows the old icon after an update] → Cosmetic and clears on its own; noted in release notes only if reported.
- [README screenshots go stale] → Refresh them in the same change.
