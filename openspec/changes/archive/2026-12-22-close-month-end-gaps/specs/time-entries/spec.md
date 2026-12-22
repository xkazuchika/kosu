## MODIFIED Requirements

### Requirement: Daily allocation plans copy to actuals

The system SHALL copy daily allocation plans into actual daily work logs and effort allocations only for dates up to the workspace's current date that have no existing actual allocations.

#### Scenario: Copy creates work log and allocations

- **WHEN** a user copies daily plans for a date with positive daily plan rows and no daily work log
- **THEN** the system creates a daily work log with total working hours equal to the date's planned total and creates one effort allocation per daily plan row

#### Scenario: Copy fills empty existing work log

- **WHEN** a user copies daily plans for a date with an existing daily work log and zero effort allocations
- **THEN** the system updates total working hours to the date's planned total and creates one effort allocation per daily plan row

#### Scenario: Copy skips date with actual allocations

- **WHEN** a user copies daily plans for a date whose daily work log already has one or more effort allocations
- **THEN** the system skips that date without changing total working hours or allocations

#### Scenario: Copy is idempotent

- **WHEN** a user runs copy after the same daily plans have already created actual allocations
- **THEN** the system skips those dates and does not duplicate allocations

#### Scenario: Copied allocations omit task

- **WHEN** the system creates effort allocations from daily allocation plans
- **THEN** each allocation references the planned project and planned hours without assigning a task

#### Scenario: Copy reports summary

- **WHEN** a planned-to-actual copy finishes
- **THEN** the system reports copied dates, created allocations, skipped dates with existing allocations, skipped future dates, and dates without plans

#### Scenario: Copy skips future dates

- **WHEN** a user copies daily plans for a month containing plans dated after the workspace's current date
- **THEN** the system creates no work logs or allocations for those dates, so planned work is not counted as actual effort
