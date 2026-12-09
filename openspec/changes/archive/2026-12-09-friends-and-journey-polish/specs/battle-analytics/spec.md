## ADDED Requirements

### Requirement: Random pick marker
In the battle log, a match where the opponent picked Random SHALL show the character they actually played, followed by a symbol marking the Random pick. Hovering the symbol SHALL say that the opponent picked Random.

#### Scenario: Opponent picked Random
- **GIVEN** the opponent picked Random and fought as KEN
- **WHEN** the match is listed in the battle log
- **THEN** its character column shows KEN with the Random symbol
- **AND** hovering the symbol shows "Picked Random"

#### Scenario: Normal pick
- **WHEN** the opponent picked KEN directly
- **THEN** the character column shows KEN with no symbol
