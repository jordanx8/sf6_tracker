-- Battle history. The first 33 columns match LPP6's battle table exactly
-- (name and meaning). player1_* is always the user.
CREATE TABLE battle (
    battle_version                  INTEGER,
    battle_sub_type                 INTEGER,
    battle_type                     INTEGER,
    replay_id                       TEXT NOT NULL UNIQUE,
    uploaded_at                     INTEGER NOT NULL,
    player1_battle_input_type       INTEGER,
    player1_character_id            INTEGER,
    player1_home_id                 INTEGER,
    player1_league_point            INTEGER,
    player1_league_rank             INTEGER,
    player1_master_league           INTEGER,
    player1_master_rating           INTEGER,
    player1_master_rating_ranking   INTEGER,
    player1_round_results           TEXT,
    player1_round_win_count         INTEGER,
    player1_fighter_id              TEXT,
    player1_short_id                INTEGER,
    player1_side_id                 INTEGER,
    player1_result                  INTEGER,
    player2_battle_input_type       INTEGER,
    player2_character_id            INTEGER,
    player2_home_id                 INTEGER,
    player2_league_point            INTEGER,
    player2_league_rank             INTEGER,
    player2_master_league           INTEGER,
    player2_master_rating           INTEGER,
    player2_master_rating_ranking   INTEGER,
    player2_round_results           TEXT,
    player2_round_win_count         INTEGER,
    player2_fighter_id              TEXT,
    player2_short_id                INTEGER,
    player2_side_id                 INTEGER,
    player2_result                  INTEGER,
    -- Added by sf6_tracker
    source                          TEXT NOT NULL CHECK (source IN ('lpp6', 'buckler')),
    ingested_at                     INTEGER NOT NULL
);
CREATE INDEX idx_battle_uploaded_at ON battle(uploaded_at);
CREATE INDEX idx_battle_p1_char ON battle(player1_character_id, uploaded_at);
CREATE INDEX idx_battle_p2_char ON battle(player2_character_id);
CREATE INDEX idx_battle_p2_short ON battle(player2_short_id, uploaded_at);

-- Closed-phase snapshots (LPP6 closed_act_data), JSON documents.
CREATE TABLE season_snapshot (
    season_id    INTEGER NOT NULL,
    type_id      INTEGER NOT NULL,
    mode_id      INTEGER NOT NULL,
    data         TEXT NOT NULL,
    source       TEXT NOT NULL CHECK (source IN ('lpp6', 'buckler')),
    created_at   TEXT,
    captured_at  INTEGER NOT NULL,
    PRIMARY KEY (season_id, type_id, mode_id)
);

-- Phase ("act") calendar, unix seconds, inclusive end.
CREATE TABLE phase (
    phase_id  INTEGER PRIMARY KEY,
    start_at  INTEGER NOT NULL,
    end_at    INTEGER NOT NULL
);

CREATE TABLE character (
    character_id  INTEGER PRIMARY KEY,
    alpha         TEXT NOT NULL,
    tool_name     TEXT NOT NULL,
    sort          INTEGER NOT NULL DEFAULT 0,
    name          TEXT NOT NULL
);

-- Last fetched Buckler profile JSON for the user and recent opponents.
CREATE TABLE profile_cache (
    short_id    INTEGER PRIMARY KEY,
    data        TEXT NOT NULL,
    fetched_at  INTEGER NOT NULL
);

-- One row per LPP6 import attempt.
CREATE TABLE import_log (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at       INTEGER NOT NULL,
    source_path      TEXT NOT NULL,
    backup_path      TEXT,
    status           TEXT NOT NULL,
    battles_added    INTEGER,
    battles_skipped  INTEGER,
    snapshots_added  INTEGER,
    message          TEXT
);
