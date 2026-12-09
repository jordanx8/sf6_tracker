# time-format Specification

## Purpose

Makes every time and date in the app read the way the user has set up Windows: their clock style (12- or 24-hour), date order and language, always in local time.

## Requirements

### Requirement: Clock style follows Windows
Every time shown in the app SHALL use the clock style from the user's Windows regional settings: 12-hour with AM/PM, or 24-hour.

#### Scenario: 24-hour setting
- **GIVEN** Windows is set to a 24-hour short time (for example `HH:mm`)
- **WHEN** a match played at 7:38 PM appears in the battle history, the battle log and the status line
- **THEN** every one of them shows 19:38

#### Scenario: 12-hour setting
- **GIVEN** Windows is set to a 12-hour short time (for example `h:mm tt`)
- **WHEN** the same match appears
- **THEN** every one of them shows 7:38 PM

### Requirement: Date order follows Windows
Every date shown in the app SHALL follow the day, month and year order of the user's Windows short date format, in the user's Windows language.

#### Scenario: Day-first dates
- **GIVEN** Windows uses the short date `dd/MM/yyyy`
- **WHEN** a match from 30 November 2026 is shown in the battle log
- **THEN** its date reads 30/11/2026

### Requirement: Local time zone
Times and dates SHALL be shown in the computer's local time zone, and daily and hourly groupings SHALL use local days and hours.

#### Scenario: Hour-of-day chart
- **GIVEN** Windows uses a 12-hour clock
- **WHEN** the hour-of-day chart is shown
- **THEN** its hours are the local hours, labelled in 12-hour style (for example 7 PM)

### Requirement: Sensible default without Windows settings
When the Windows regional settings can't be read, the app SHALL format times and dates with the default conventions of the user's language.

#### Scenario: Settings unavailable
- **WHEN** the regional settings can't be read
- **THEN** times and dates are still shown, using the language's default format
