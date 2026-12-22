## ADDED Requirements

### Requirement: Missing weekday visibility before submission

The system SHALL list weekdays without a saved daily work log, up to the workspace's current date, before a member/month is submitted. The list SHALL NOT block submission, because the system does not know holidays or leave. Dates before both the member's registration and first saved work log SHALL be excluded.

#### Scenario: Weekdays have no entry

- **WHEN** a member or administrator views a draft, open member/month with weekdays that have no work log
- **THEN** the system shows the number of those weekdays with links to each date and still allows submission

#### Scenario: Weekend or future date has no entry

- **WHEN** a Saturday, Sunday, or date after today has no work log
- **THEN** the system does not list that date as missing

### Requirement: Future month submission is rejected

The system SHALL reject submission of a month that has not started in the workspace time zone.

#### Scenario: User submits a future month

- **WHEN** a member or administrator attempts to submit a month after the current month
- **THEN** the system rejects the request and leaves the submission state unchanged
