-- Random picks (buckler-sync "Character actually played", "Repair stored Random picks").
-- Matches store the character actually played; these flags note that Random was picked
-- on character select. Rows still holding Buckler's Random id (254) are flagged here and
-- repaired by the next sync where Buckler still lists them.
ALTER TABLE battle ADD COLUMN player1_random_pick INTEGER NOT NULL DEFAULT 0;
ALTER TABLE battle ADD COLUMN player2_random_pick INTEGER NOT NULL DEFAULT 0;
UPDATE battle SET player1_random_pick = 1 WHERE player1_character_id = 254;
UPDATE battle SET player2_random_pick = 1 WHERE player2_character_id = 254;

-- One-time jobs that have run (for example the Random-pick repair walk).
CREATE TABLE maintenance (
    name     TEXT PRIMARY KEY,
    done_at  INTEGER NOT NULL
);
