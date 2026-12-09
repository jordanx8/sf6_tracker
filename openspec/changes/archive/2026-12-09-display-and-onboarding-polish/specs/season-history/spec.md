# Spec Delta

## MODIFIED Requirements

### Requirement: Closed-phase snapshots
The season history screen SHALL show, for each closed phase, the user's per-character league results as recorded at the end of the phase: the characters played, their league or rank, LP, MR, and peak MR for the phase (following the phase peak MR source rules).

#### Scenario: View an imported phase
- **WHEN** the user opens Phase 10 in season history
- **THEN** the per-character results imported from LPP6 for Phase 10 are shown

#### Scenario: Peak MR column
- **GIVEN** Buckler reported a Phase 13 peak of 1,740 MR for AKUMA, who finished at 1,725
- **WHEN** the user opens Phase 13 in the Calendar
- **THEN** AKUMA's row shows MR 1,725 and Peak MR 1,740

#### Scenario: Peak from matches for an older phase
- **GIVEN** Buckler has no peak data for Phase 10
- **WHEN** the user opens Phase 10
- **THEN** each character's Peak MR is the highest MR in the stored Phase 10 matches, marked as coming from matches
