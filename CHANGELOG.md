# Changelog

All notable changes to SF6 Tracker. Versions follow [semantic versioning](https://semver.org/).
Download releases from the [Releases page](https://github.com/jordanx8/sf6_tracker/releases).

## [Unreleased]

### Changed
- "What's new" in the update notice now shows release notes formatted (headings, lists, bold text, GitHub links) instead of raw Markdown.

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

[0.3.0]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.3.0
[0.2.1]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.2.1
[0.2.0]: https://github.com/jordanx8/sf6_tracker/releases/tag/v0.2.0
