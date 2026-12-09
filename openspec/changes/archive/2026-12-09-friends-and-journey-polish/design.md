# Design

## Context

See proposal.md for motivation and specs/ for the required behavior. Relevant current state:

- **Friends** (`screens/Friends.tsx`) renders `data.friends` as already sorted by the backend. Nothing on the screen is clickable except refresh.
- **Matchups** (`screens/Matchups.tsx`) already supports a head-to-head view through the URL: `?opponent=<short_id>&name=<fighter>`. The battle log's opponent-name click uses it. The opponent is applied *on top of* the screen's filter state, which is restored from settings and auto-saved by `usePersistedFilters('matchups', state, ...)` 400 ms after any change.
- **Friend record parity:** the backend friend record (`stats/friends.py::head_to_head`) counts every row with `player2_short_id = ?`. The Matchups battle query with `phase=null`, `battle_type=null`, no character filters, both input types and `opponent_short_id` (`stats/filters.py::where`) selects exactly the same rows. So "all time, all battle types" gives the same numbers with no backend change.
- **Rank Journey chart** (`screens/Journey.tsx::JourneyChart`) draws each streak as a Recharts `ReferenceArea` with an `insideTop` label, and best/low as `ReferenceDot` labels. Recharts does no collision handling between reference labels.

## Goals / Non-Goals

**Goals:**
- No backend or API changes.
- The one-off head-to-head view never writes to saved settings.
- Label placement is a pure, unit-testable function, separate from Recharts.

**Non-Goals:**
- Zooming or brushing the Rank Journey chart (possible later work).
- Changing which streaks are detected (still 4+ wins via `winStreaks`).
- Searching friends by anything other than fighter name, or keeping the search text after the screen is left.

## Decisions

### D1. Friend search is local component state

A `useState` string on the Friends screen, with a `useMemo` filter over `data.friends` using `fighter_id.toLowerCase().includes(q.toLowerCase())`. Route changes unmount the screen, so "clears when the screen is left" comes for free.

- *Alternative:* store it in settings like other filters. Rejected: the spec says it must not persist.
- Placement: in the `ScreenLayout` `aside`, to the left of "Checked ..." and refresh. It's a small `TextField` with a search icon and a clear button.
- The "no friends match" empty state only appears when a search is active and nothing matches. The existing "no friends on Buckler" message is unchanged.

### D2. Click-through uses a URL flag; Matchups keeps a separate transient state

Friends navigates to `/matchups?opponent=<short_id>&name=<fighter_id>&scope=all`.

In Matchups:
- `state` (saved, persisted) stays as it is.
- A new `oneOff: Saved | null` is derived when `scope=all` is present: `defaultFilters(null, { phase: 'all', battleType: null })` with `tab: 0` (Battle log) and the saved `mode`.
- The screen renders from `oneOff ?? state`. While `oneOff` is active, the `set()` patches go to `oneOff`, not `state`.
- `usePersistedFilters` only watches `state`. Since `state` doesn't change during the one-off view, nothing is saved. No change to the hook is needed.
- Clearing the opponent banner (`setParams({})`) drops the flag, and the screen falls back to the saved filters. Opening Matchups from the rail has no params, so it shows the saved state.

*Alternatives considered:*
- **Writing all-time filters into `state` and restoring them later.** Rejected: fragile. A crash or quick navigation would leave the saved filters overwritten.
- **Disabling persistence with a flag on `usePersistedFilters`.** Rejected: the hook's first-render skip ref makes enable/disable transitions easy to get wrong. A separate state object is simpler to reason about.

The battle log's own opponent-name click stays as it is: it keeps the current filters, matching the existing "Opponent drill-down" behavior.

### D3. Record cell becomes a link-styled button

For friends with matches, `RecordCell` wraps its content in a `ButtonBase` (or an MUI `Link component="button"`). It gets an underline/hover style, an aria-label like "Show matches vs <name>", and stays keyboard-focusable. The per-type breakdown tooltip stays as it is. "No matches" stays plain text with no handler. Navigation uses `useNavigate` and URL-encodes the name.

### D4. Streak label placement as a pure function

Add `placeChartLabels(items, plotWidth)` in `lib/` (for example `lib/chartLabels.ts`). It works in data-index space converted to pixels: `px = idx / (n - 1) * plotWidth`.

- Input: the best label (anchor index, text), the low label, and the streak labels (center index, text, length).
- Estimated width: `text.length * ~6.2px` at 11px font, plus padding. A text-metrics measurement isn't needed for this font size, and a fixed estimate keeps it testable.
- Order: best, then low, then streaks sorted by length (descending), with ties broken by earlier index.
- Each label becomes an interval `[x - w/2, x + w/2]`, clamped into `[0, plotWidth]`. A label clamped on the left gets `textAnchor: start`, on the right `textAnchor: end`, otherwise `middle`.
- Only labels on the top row compete for space: streak labels and the best label, since the best label sits near the top. The low label sits at the bottom and only competes with other bottom labels. Each label is placed in a row's occupied-interval list and skipped if it overlaps anything there.
- Output: for each streak, `{ show: boolean, x, anchor }`, and anchors for best and low.

The chart then renders streak `ReferenceArea`s without a `label`, and draws shown labels through a custom `label` content element (or a `Customized` layer) at the computed x and anchor. Plot width comes from `ResponsiveContainer` (`onResize`, or reading the chart's offset in a `Customized` component).

*Alternatives:* raising the streak minimum as data grows (rejected: streaks disappear and short ranges become inconsistent with long ones); multiple staggered label rows (rejected: clutter, and it still overflows with hundreds of streaks).

### D5. Streak length in the tooltip

Precompute `streakAt: Map<idx, length>` from `journeyStreaks`. `ChartTooltip` adds a line such as "4-win streak" (in the streak color) when the hovered index falls inside one. This is shown for every streak, labeled or not, which makes the tooltip consistent.

### D6. "Rank Journey" capitalization

Change `SCREEN_LABELS.journey` and both `ScreenLayout` titles in `Journey.tsx`. Update the `onboarding.test.tsx` expectation and the README headings and prose that name the screen. CHANGELOG entries for past releases are left unchanged.

### D7. Store the character actually played; flag Random picks

Buckler reports two character ids per player: `character_id` (the character-select choice, 254 for Random) and `playing_character_id` (the fighter played). `replay_to_battle` currently prefers `character_id`, so a Random pick is stored as 254 and every stat counts it as a separate "#254" character.

- `replay_to_battle` stores `playing_character_id` (falling back to `character_id` when it is missing or also 254) and sets `playerN_random_pick = 1` when `character_id` is 254. This applies to both the user and the opponent.
- Migration `003` adds `player1_random_pick` / `player2_random_pick` (integer, default 0) after the LPP6 columns, flags every stored row whose character is 254, and adds a `maintenance(name, done_at)` table.
- **Repair:** Buckler only keeps about the last 100 matches per battle type, and stored rows are never re-inserted (`ON CONFLICT DO NOTHING`). On the first sync cycle after the migration, while unresolved 254 rows exist and the `random_repair` marker is not set, the cycle walks every page of every battle type instead of stopping at the first known match. For each fetched replay that was a Random pick, it updates the stored row's character where it is still 254. The marker is then set, so this costs at most one extra full walk (40 page requests) ever. While walking, each cycle also repairs any known 254 rows on the pages it fetches anyway, which is free.
- LPP6 imports keep LPP6's values. Rows imported with 254 are flagged as Random picks; their real character is unknown.
- `battle_dict` exposes `my_random_pick` and `opponent_random_pick` as booleans. Nothing else changes in stats: they already group by the character columns, so repaired rows move to the right character automatically.
- The battle log's Character column shows a small dice icon after the character name when `opponent_random_pick` is true, with the tooltip "Picked Random". `charName` still shows "Random" for any row that couldn't be repaired.

*Alternatives:* keep 254 and add a separate "played" column. Rejected: every stat and filter would have to choose a column, and the user wants the played character everywhere. A full walk on every launch was also rejected: it would cost 40 requests per launch forever, because rows older than Buckler's window never resolve.

## Risks / Trade-offs

- [Buckler's `playing_character_id` semantics for Random are inferred, not confirmed by a stored fixture] -> If it is also 254 or missing, the row keeps 254 and still shows as "Random" with the flag, so nothing gets worse. Add a fixture once a real Random replay is captured.

- [Label width is estimated, not measured] → A slight overestimate leaves a little gap between labels, which is acceptable. Unit tests pin down the overlap rule using the same estimate.
- [Plot width is unknown on first render] → Until width is known, render no streak labels (shading only). The label pass runs once the width is available.
- [`scope=all` view can be edited] → Chip edits while in the one-off view apply only to that view and are thrown away when it's left. This is deliberate, since saved filters must not change.
- [Name in URL] → `fighter_id` is user-generated, so it's URL-encoded. It's only used for display; the filter uses `short_id`.
