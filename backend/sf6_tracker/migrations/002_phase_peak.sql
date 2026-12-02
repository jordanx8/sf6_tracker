-- Highest MR per phase and character (live-monitor "Phase peak MR source").
-- source 'buckler' comes from Buckler's act "highest" data; 'matches' is reserved
-- for a value derived from stored matches (normally computed on read instead).
CREATE TABLE phase_peak (
    season_id    INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    peak_mr      INTEGER NOT NULL,
    source       TEXT NOT NULL CHECK (source IN ('buckler', 'matches')),
    captured_at  INTEGER NOT NULL,
    PRIMARY KEY (season_id, character_id)
);
