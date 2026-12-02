# Migrating from LPP6

SF6 Tracker imports your LPP6 match history and closed-season data. It never
changes anything in the LPP6 folder. It only reads from it.

## What gets imported

| LPP6 file | What it is | Imported as |
|---|---|---|
| `user/lpp_<your id>.db` | Every match LPP6 recorded | `battle` table, every field copied exactly |
| `user/act_data.db` | Your per-character league results for each finished phase | `season_snapshot` table |
| everything else in `user/` | Caches, overlay settings, UI state | Backed up, not imported |

LPP6's `assets/session.pkl` and Chrome profile hold your login cookies. They are
**not** backed up or imported. SF6 Tracker creates its own login session.

## Running the import

**From the app:** open **Settings** and choose **Import from LPP6...**. It fills in
the LPP6 folder on your Desktop. The app never opens the import by itself; until
you have matches, each screen links to Settings. You can run it again any time.

**From the command line:**

```powershell
.venv\Scripts\python -m sf6_tracker import-lpp6 "$env:USERPROFILE\OneDrive\Desktop\lpp6"
```

You can pass either the LPP6 install folder or its `user` folder. If you leave
out the path, the command uses the `lpp6` folder on your Desktop.

Example output:

```
Battles in LPP6:   7710
  added:           7710
  already present: 0
Season snapshots:  14 (14 added)
Wins/Losses/Draws: 4089 / 3620 / 1
Match dates:       2025-08-12 14:34 -> 2026-11-30 19:38
Verification:      passed (every battle field-by-field, count/W/L/D/date totals, season snapshots)
```

## What happens during an import

1. **Backup.** The whole LPP6 `user` folder is copied to
   `%LOCALAPPDATA%\sf6_tracker\backups\lpp6-<date>-<time>\`, together with a
   `MANIFEST.json` listing every file's size and SHA-256 hash. LPP6 may still be
   running, so each file is copied again if it changes during the copy, and every
   copied database must pass SQLite's integrity check. If the backup fails,
   nothing is imported.
2. **Import.** The import reads the backup copy, never the live LPP6 folder. New
   matches are added in a single transaction. Matches that are already stored are
   identified by `replay_id` and skipped, whether they came from an earlier
   import or from Buckler sync.
3. **Verify.** Before the transaction commits, every LPP6 match is checked field
   by field against what was stored. Totals (count, wins, losses, draws, first
   and last date) and season snapshots are compared too. If anything differs,
   the whole import is rolled back and the failing check is reported.

Running the import again is always safe. It only adds matches LPP6 recorded since
the last run, so you can keep LPP6 running alongside SF6 Tracker and re-import
before you retire it.

## Recovery

- **Your LPP6 folder is untouched.** You can go back to using LPP6 at any time.
- **Backups are kept indefinitely** in `%LOCALAPPDATA%\sf6_tracker\backups\`.
  Each backup is a complete LPP6 `user` folder and can be imported directly:
  ```powershell
  .venv\Scripts\python -m sf6_tracker import-lpp6 "$env:LOCALAPPDATA\sf6_tracker\backups\lpp6-20261201-112819"
  ```
  To check a backup is intact, compare its files with the hashes in its `MANIFEST.json`.
- **Starting over.** Close SF6 Tracker, delete (or rename)
  `%LOCALAPPDATA%\sf6_tracker\tracker.db`, and import again. Matches synced from
  Buckler that LPP6 never saw are lost unless Buckler still shows them (it keeps
  roughly your last 100 per battle type), so prefer renaming the file over
  deleting it.
- **Import history.** Every attempt, successful or not, is recorded in the
  `import_log` table of `tracker.db`.
