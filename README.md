# SF6 Tracker

**A Street Fighter 6 ranked companion for Windows.** SF6 Tracker follows your
matches as you play: LP and MR, your form this session, and who you just faced.
It also keeps your whole match history on your own PC, so you can dig into
matchups, track your climb and see how each season went, and shows which of
your friends are on.

It reads your data from Capcom's Buckler's Boot Camp site using your own login,
and stores everything locally. It's a free, unofficial replacement for LPP6
that can import your LPP6 history.

> SF6 Tracker is a fan-made tool. It isn't affiliated with or endorsed by Capcom.

![The Session screen: current MR with this session's trend, sets, momentum, the current matchup and a scouting card for the last opponent](docs/images/session.png)

## What it shows

### Session: tonight at a glance
- Your current **LP or MR** and how much you've gained or lost this session, with a trend line, plus your **peak MR this phase** for the character you're playing.
- Your **record this session** (wins-losses, matches and win rate), right in the headline.
- **Sets** played this session, your **momentum** ("On a roll: 3 wins in a row", "Tilting") and the current matchup's win rate.
- A **scouting card** for the opponent you just played: their character, LP/MR, your overall record against them, and their mains this phase with peak MR.
- Further down: your last-100 and phase win rates, Master Rating ranking (country, character, overall), battle-stat averages, and Drive and SA gauge usage.
- The **battle history** shows each match's running set score against that opponent (0-1, 1-1, 2-1) and, for ranked matches, the LP or MR it gained or lost. Hover a match for its round score.
- An **Opponent names** switch hides names, which is handy when streaming.

The Session screen is shown at the top of this page.

### Matchups: where you win and where you don't
- A **heat grid** of your characters against every character you've faced: blue for winning, red for losing, fainter where you've played fewer games.
- Click a cell for that matchup's record, sets and latest games. The battle log below narrows to it.
- A full **battle log** with search, viewable as individual matches, consecutive sets, or totals per opponent, plus win rates by character, league, day and time of day.
- When a player picks **Random**, the match counts as the fighter they actually played. A dice icon in the battle log marks an opponent's Random pick.

![The Matchups screen: a heat grid of win rates by character pairing above the battle log](docs/images/matchups.png)

### Rank Journey: your climb
- LP or MR over a phase, drawn over the **league bands** (Platinum 5, Diamond 1, ...), with your best and lowest points marked and win streaks of 4 or more highlighted.
- Labels never overlap: when streaks are close together, the longest is labeled. Hover any point in a streak to see its length.
- Your **longest win and lose streaks** in the range (for example 13 W · 9 L), next to your best, low and average.
- Your record against each opponent character, sortable by any column.

![The Rank Journey screen: an LP line climbing from Platinum 5 into Diamond 1, with best and low points marked and a win streak shaded](docs/images/journey.png)

### Calendar: your seasons
- A heatmap of the **days you played** in each phase, colored by win rate, and the **hours of the day** you play.
- Phase totals by mode and character, and your end-of-phase league results with each character's **peak MR** for the phase.

![The Calendar screen for Phase 13: a heatmap of days played colored by win rate, an hour-of-day strip, phase totals, and final league results with peak MR](docs/images/calendar.png)

Peak MR comes from Buckler. When Buckler has no peak for a phase (older phases, or while
offline), the app uses the highest MR in your stored matches and marks it "from matches".

### Friends: who's on
- Your mutual Buckler friends, **online first**: Buckler's status for each (for example Menu), and which **Battle Hub** server or **custom room** they're in, including whether the room needs a passcode.
- When each friend **last played**, their main with MR (or LP), and **your record against them** from your match history. Hover the record to split it by mode, or click it to open every match against that friend in the Matchups battle log.
- **Search** (top right) filters the list by name.
- The list is fetched when you open the screen and reused for 5 minutes. **Refresh** (top right) gets it again right away, and the header says how long ago it was checked.

![The Friends screen: friends listed online first with their status, Battle Hub server or custom room, when they last played, their main with MR, and your record against them](docs/images/friends.png)

Screenshots use real match data with player names replaced, in the Night theme. The
Friends screenshot uses made-up friends.

Session, Matchups, Rank Journey and Calendar are filtered with the chips under
their title: your character, the opponent's character, phase or date range, mode
(Ranked, Casual, Battle Hub, Custom Room) and their input type (Classic or Modern).
Rank Journey always shows one character's ranked matches, since that's where LP and MR
change: it has no mode chip, and its Character chip starts on the character of your
latest ranked match.

## Getting started

### Requirements
- Windows 10 or 11, with the Microsoft Edge WebView2 Runtime (already included in Windows 11; the app links to it if it's missing).
- A CAPCOM ID linked to your Street Fighter 6 account.

### Install
1. Download the latest `sf6_tracker-vX.Y.Z-win64.zip` from the
   [Releases page](https://github.com/jordanx8/sf6_tracker/releases/latest).
2. Extract it somewhere permanent, for example `%LOCALAPPDATA%\Programs\SF6 Tracker`.
3. Run `sf6_tracker.exe`. Pin it to Start or the taskbar if you like.

The app isn't code-signed, so Windows may show "Windows protected your PC" the
first time. Choose **More info → Run anyway**.

### First launch
1. **Coming from LPP6?** Open **Settings** (the gear at the bottom of the left
   rail) and choose **Import from LPP6...**. It fills in the `lpp6` folder on
   your Desktop. Your LPP6 folder is only read, never changed, and it's backed
   up first. Until you have matches, each screen links to Settings. See
   [Importing from LPP6](docs/migration.md).
2. **Log in to Buckler.** Click **Log in to Buckler**. A login window opens on
   Capcom's own page. Sign in, complete any verification it shows, then pick
   your platform. The window closes by itself and syncing starts.

From then on, keep the app open while you play. New matches appear within
about a minute, and the Session screen updates on its own.

## Everyday use

- **Start a fresh session:** use the **Since** chip on the Session screen, then
  "Start a new session now". This resets the session stats and the LP/MR change.
- **LP or MR:** use the toggle at the top of Session and Rank Journey.
- **Day or Night:** choose **Settings → Theme**. **Match Windows** (the default)
  follows your Windows light or dark app mode and switches with it; **Night** and
  **Day** stay put.
- **Refresh now:** use the circular-arrows button in the left rail. Normally
  the app checks Buckler every 45 seconds; you can change that in Settings.
- **Session expired:** Capcom logins expire from time to time. When that
  happens, a **Log in to Buckler** button appears; log in again the same way.
- **Offline:** everything still works from your stored history. The status bar
  at the bottom says when the data isn't live. The Friends screen needs Buckler,
  so offline it shows the last list it fetched, if any.

## Updates

When the app starts, it checks once for a newer release on GitHub. If there is
one, a banner offers **What's new**, **Update now** and **Skip this version**.

**Update now** downloads the new version, checks that it's a signed build from
this project, and restarts into it. If the new version doesn't start, the app
puts the previous version back and tells you. Your data isn't in the program
folder, so nothing is lost either way.

If the app can't update itself (for example, it's in a folder you can't write
to), the banner offers **Download** instead. Then close the app, download the new
zip, and replace the program folder with the new one. Versions up to v0.4.0
can't update themselves: install v0.5.0 this way once.

You can turn the check off in **Settings → Updates**.

## Your data and privacy

- **Everything stays on your PC**, in `%LOCALAPPDATA%\sf6_tracker`: your match
  history, LPP6 backups, settings, logs and the Buckler login session. Your
  friend list is only kept in memory while the app runs; it's never saved.
- **Your password is never seen or stored.** You type it into Capcom's own page;
  the app keeps only the session cookies needed to stay logged in.
- **The app only talks to:**
  - Buckler's Boot Camp (`streetfighter.com`), to read your profile and matches, and
    your friend list when you open the Friends screen (at most every 5 minutes
    unless you click Refresh).
  - GitHub, once per launch, for the update check, and to download an update when
    you click **Update now**. Those requests carry no personal data.
- **To remove everything:** delete the program folder and `%LOCALAPPDATA%\sf6_tracker`.
  Back up that data folder first if you want to keep your history.

## Troubleshooting

| Problem | What to do |
|---|---|
| The login window keeps showing a Cloudflare check | Complete it in that window. If it loops, close the window and try again from the login button. |
| Logged in but nothing syncs | After the Capcom login, make sure you picked your platform on Buckler's "select platform" page. |
| Friends says "Log in to Buckler" or "Couldn't reach Buckler" | The friend list comes live from Buckler. Log in with the button, or click Refresh once you're back online. |
| "Fail fetch" in the status bar | Buckler may be down or under maintenance. The app retries automatically, backing off up to 5 minutes. |
| "Couldn't check for updates" in Settings | You're offline, or GitHub is rate-limiting. The app works normally; download releases from the Releases page instead. |
| v0.2.0 crashes at launch with "Failed to resolve Python.Runtime.Loader.Initialize" | Windows blocked the downloaded files. Use v0.2.1 or later, which fixes this. For v0.2.0, right-click the zip → Properties → **Unblock** before extracting. |
| Nothing opens when you launch it | It may already be running; launching again brings the open window to the front. Logs are in `%LOCALAPPDATA%\sf6_tracker\logs`. |

Found a bug or have an idea? [Open an issue](https://github.com/jordanx8/sf6_tracker/issues).

## For developers

SF6 Tracker is a Python (FastAPI, SQLite) backend with a React + TypeScript
frontend, packaged as a Windows desktop app with pywebview and PyInstaller.

- [Development setup](docs/development.md): building, running and testing
- [Releasing](docs/releasing.md): tag-driven GitHub releases
- [Buckler endpoints](docs/buckler-endpoints.md): what the app reads, and how
- [Importing from LPP6](docs/migration.md): how the import and its verification work
- `openspec/`: specs and change history
