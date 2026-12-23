## MODIFIED Requirements

### Requirement: Required monthly submitters

The system SHALL determine the members whose submissions are required for a month consistently across submission summaries and monthly-close checks, using each member's start date.

#### Scenario: Active member existed by month end

- **WHEN** a member is active and their start date is no later than the end of the target month
- **THEN** that member requires a submission for the month

#### Scenario: Inactive member has monthly activity

- **WHEN** an inactive member has a work log, allocation, daily plan, monthly plan, capacity, or existing submission for the target month
- **THEN** that member remains in the required-submitter set and an administrator can resolve the submission

#### Scenario: Member did not yet exist

- **WHEN** an active member's start date is after the end of the target month and they have no target-month activity or submission
- **THEN** that member is not required to submit that month

#### Scenario: Member has records before the start date

- **WHEN** a member has a work log, allocation, plan, capacity, or submission in a month before their start date
- **THEN** that member requires a submission for that month

### Requirement: Missing weekday visibility before submission

The system SHALL list weekdays without a saved daily work log, up to the workspace's current date, before a member/month is submitted. The list SHALL NOT block submission, because the system does not know holidays or leave. Dates before both the member's start date and first saved work log SHALL be excluded.

#### Scenario: Weekdays have no entry

- **WHEN** a member or administrator views a draft, open member/month with weekdays that have no work log
- **THEN** the system shows the number of those weekdays with links to each date and still allows submission

#### Scenario: Weekend or future date has no entry

- **WHEN** a Saturday, Sunday, or date after today has no work log
- **THEN** the system does not list that date as missing
