## Context

The Session screen gets everything from `GET /api/monitor` (`stats/monitor.py::monitor`). Its `recent` list is `select_battles(Filters(battle_type=...), newest_first=True)[:RECENT_LIMIT]` (30 rows; the screen shows 15), each item built by `battle_dict`. The query already loads the full filtered history before slicing.

Stored LP/MR are recorded at the **start** of each match (see `_profile_points` and `_points` in `monitor.py`), so a match's effect is only visible at the user's next match, or in a profile fetched after it. The cached profile (`load_profile`) lists every character's current LP/MR in `summary.character_league`, with a `fetched_at` time.

Sets already exist as "consecutive matches against the same opponent" in `stats/battlelog.py::consecutive_sets`, used by the Session's set strip.

## Goals / Non-Goals

**Goals:**
- Compute the running set score and the LP/MR change once, in the backend, where the full history, phases and profile are available.
- Keep the battle log (Matchups), `battle_dict` and its other callers unchanged.

**Non-Goals:**
- Per-match point changes anywhere other than the Session battle history.
- Storing point changes in the database; they are derived on each request.
- Any new Buckler request: the profile is the one the sync already caches.

## Decisions

### D1. New fields only on the monitor's `recent` items

Each `recent` item gets `set_wins`, `set_losses`, `lp_change` and `mr_change` (the changes are `null` when unknown or not applicable). They are added in `monitor()` after `battle_dict`, not in `battle_dict` itself, so the battle log API is unchanged.

*Alternative:* compute in the frontend from the 30 rows. Rejected: it can't see a set's earlier matches beyond the list, the next match of the same character in another battle type, phases, or the profile's `fetched_at`.

### D2. Running set score from the filtered history

Walk the filtered rows (the same list `recent` is cut from) oldest to newest, keeping a running wins/losses count that resets whenever the opponent's `short_id` changes. Draws add to neither. Because the full filtered list is already loaded, a set cut off at the 30th row is counted from its real start at no extra cost.

The set follows the panel's battle type: with Rank Match selected, a Casual match in between is not in the list and doesn't split the set. This matches the set strip, which also groups the filtered list.

### D3. Point change from the next ranked match of the same character

For each `recent` item that is a Rank Match, the change is `next - this`, where `next` is the value at the user's next Rank Match with the same character (`player1_character_id`) in the same phase, looked up regardless of the panel's battle type. One query loads the user's Rank Matches from the oldest `recent` item onward, ordered by time; a single pass keeps, per character, the next match's values.

- For a character's latest Rank Match, `next` comes from the cached profile's `character_league` entry, used only if the profile was fetched after that match and in the same phase.
- The phase of a timestamp comes from the `phase` table (the lookup `current_phase` already uses). When `next` is in another phase, the change is `null`.
- `is_real_lp` / `is_real_mr` (from `codes`) guard both ends: a placement LP (-1) or an unearned MR (0) gives `null`.
- Both `lp_change` and `mr_change` are returned; the frontend shows the one matching the Session's LP/MR toggle, so switching the toggle needs no new request.

*Alternative:* the stored value of the next row in the list. Rejected: the next row can be another character or battle type, which gives wrong numbers.

### D4. Frontend rendering

- **Battle history row:** `ResultBadge`, then the running set score (`set_wins-set_losses`) where the round score was, the opponent name, then the change for the toggle's point type as a signed, colored number (the existing `Delta` style, "+18" / "-16"), then the opponent's character and the time. A row with no change shows nothing in that slot, keeping the columns aligned. The row's `title` becomes "<date and time> · rounds 2-1".
- **Headline:** a right-hand block in `Headline` labeled "This session". It shows wins-losses at about the size of the headline value, in the win and loss colors, with "<n> matches · <win rate>" under it, or "No matches yet". The data is `data.session` (`matches`, `wins`, `losses`, `win_rate`), passed in as a prop. The muted "This session: ..." line below the scouting card is removed.

## Risks / Trade-offs

- [The profile lags the latest match, so its change stays blank for a while] → It fills in after the next profile fetch; showing nothing beats guessing from the profile's previous value.
- [Buckler's LP/MR at match start might differ from the previous match's end value (for example a decay or correction between matches)] → The change then includes that adjustment. This is rare, and the numbers still add up to the headline's session change.
- [The extra query and pass on every monitor request] → It's bounded by the time span of 30 recent rows and uses the existing `battle` time index. The monitor is polled every 60 s.
- [A set split by a long break (same opponent, hours apart) still counts as one set] → This is the same definition as the set strip and the battle log; changing it is out of scope.
