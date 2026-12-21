# Changelog

All notable changes to SF6 Tracker. Versions follow [semantic versioning](https://semver.org/).
Download releases from the [Releases page](https://github.com/jordanx8/sf6_tracker/releases).

## [0.7.0] - 2026-12-21

### Added
- **Session battle history**: each match shows the running score of the set against that opponent (0-1, 1-1, 2-1) instead of the round score. A set is back-to-back matches against the same opponent, counted from its first match even when that one is further back than the list shows.
- **Session battle history**: ranked matches show the LP or MR they gained or lost (for example +16 or -12), following the LP/MR switch. The newest match fills in once the app has fetched your profile after it.
- **Rank Journey**: your longest win and lose streaks in the range, next to Best, Low and Average (for example 13 W · 9 L).
- **Rank Journey**: the "By opponent character" table sorts by any column. Click a header to sort, and click again to reverse.

### Changed
- **Session**: your record this session (wins-losses, matches and win rate) is now shown large in the headline, instead of a small line under the last opponent.
- **Session**: hover a battle history match to see its round score, next to its date and time.
- **Rank Journey** always shows one character's ranked matches, since that's where LP and MR change. The Mode filter is gone, the character filter is labeled **Character** and has no All Characters option, and it starts on the character of your latest ranked match.

### Fixed
- **Rank Journey**: league band labels (like "Master" or "2200 MR") no longer pile on top of each other or the streak labels in the chart's top-left corner. A band too thin to fit its label now shows none.

## [0.6.1] - 2026-12-09

### Added
- **Friends**: a search box filters the list by name. Click a friend's record to open every match against them in the Matchups battle log, across all phases and modes, so the numbers match. Your saved Matchups filters stay as they were.
- Battle log rows show a dice icon when the opponent picked Random.
- Rank Journey: hover a point inside a win streak to see the streak's length.

### Changed
- When a player picks Random, the match now counts as the fighter they actually played, everywhere in the app. Matches you already have are fixed on the first sync after updating, for as far back as Buckler still lists them (about the last 100 per mode). Older Random matches show as "Random" instead of "#254".
- Rank Journey: streak labels no longer pile on top of each other or on the best/low labels. When streaks are close together the longest one is labeled, and labels at the edges stay inside the chart.
- Consistent capitalization: "Rank Journey", the Matchups tabs (Battle Log, By Character, ...), filter labels (Their Input, All Time, All Characters) and table column names.
- Battle log columns after Opponent are now Character, Control, LP and MR instead of "Player2 ...".

### Fixed
- The battle log's losses column read "Loses".

## [0.6.0] - 2026-12-09

### Added
- **Friends** screen (new icon in the left rail): your mutual Buckler friends at a glance.
  - Who's online, with Buckler's status (for example Menu), and which Battle Hub server or custom room they're in, including whether the room needs a passcode.
  - When each friend last played, their main character with MR (or LP), and your all-time record against them. Hover the record to see it by mode (Ranked, Casual, Battle Hub, Custom Room).
  - Online friends are listed first, then everyone by most recent play.
- The friend list is fetched when you open the screen and reused for 5 minutes; **Refresh** gets it again right away, and the header shows how long ago it was checked. It's never fetched in the background, and nothing about your friends is saved.

## [0.5.0] - 2026-12-04

### Added
- **Update now**: the update notice downloads the new version, checks that it's a signed build from this project, and restarts into it. A progress bar and Cancel show while it downloads. If the new version doesn't start, the previous one is restored and the app tells you.
- Settings → Updates shows the progress of an update and the result of the last one.

### Changed
- If the app can't update itself (its folder isn't writable, or the release isn't signed), the notice offers Download with the reason.

### Fixed
- The Session headline's "this session" LP/MR change was off by one match: it counted the result of the last match played before the session started. It now measures from your points at the start of the session's first match.

Versions up to v0.4.0 can't update themselves: download this version from the Releases page and replace the program folder once. Updates after that happen in the app.

## [0.4.0] - 2026-12-01

### Added
- Day theme. Choose **Settings → Theme**: Match Windows (the default, follows your Windows light or dark app mode and switches with it), Night or Day.
- Peak MR: "Peak this phase" in the Session headline, and a Peak MR column in the Calendar's final league results. It comes from Buckler, or from your stored matches (marked "from matches") when Buckler has none.

### Changed
- Times and dates follow your Windows regional format (12- or 24-hour clock, your date order), in local time: battle history, the battle log, chart labels and the Calendar.
- The LPP6 import no longer pops up on first launch. It's in Settings, and screens link there until you have matches.
- "What's new" in the update notice now shows release notes formatted (headings, lists, bold text, GitHub links) instead of raw Markdown.
- Chart hover highlights and tooltips use the theme's colors instead of a fixed light gray.
- Refreshed README screenshots.

### Fixed
- The download is about 13 MB smaller: an image library used only to draw the icon was being packaged into the app.

## [0.3.0] - 2026-12-01

### Added
- App icon: a win-rate ring (blue for wins, red for losses) on the exe, the window title bar and taskbar, and at the top of the left rail.

### Changed
- New Versus color theme: near-black surfaces, electric blue for you and your wins, red for opponents and losses, green for gains.
- Blue is you, red is them. Opponent names are red everywhere, the last-opponent card has a red outline, and the overall record shows your wins in blue and theirs in red.
- The matchup heat grid and calendar now run from blue (winning) to red (losing).
- Refreshed README screenshots.

## [0.2.1] - 2026-12-01

### Fixed
- The app failed to open when run from a downloaded zip ("Failed to resolve Python.Runtime.Loader.Initialize"). Windows marks downloaded files, and .NET refused to load the app's own DLLs; the app now ships a config file that allows it.

## [0.2.0] - 2026-12-01

### Added
- First public release.
- Imports your LPP6 data (battles, phases, season results) with a backup and field-by-field verification.
- Live Buckler sync of Ranked, Casual, Battle Hub and Custom Room matches, with in-app login through a browser window when the session expires.
- Session, Matchups, Rank journey and Calendar screens in the Midnight theme.
- Opponent lookup while you play: last opponent's record, mains and play counts.
- Update notice at launch when a newer release is on GitHub (notify only; it never downloads anything).

[0.5.0]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.5.0
[0.4.0]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.4.0
[0.3.0]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.3.0
[0.2.1]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.2.1
[0.2.0]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.2.0
