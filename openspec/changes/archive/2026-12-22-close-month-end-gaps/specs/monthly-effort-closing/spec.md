## ADDED Requirements

### Requirement: Effort closing respects the calendar

The system SHALL reject effort review and confirmation for a month that has not started in the workspace time zone, and SHALL require explicit acknowledgement before starting review ahead of the current month's last day.

#### Scenario: Administrator closes a future month

- **WHEN** an administrator attempts to start review of or confirm a month after the current month
- **THEN** the system rejects the transition without changing state or history

#### Scenario: Administrator closes the current month early

- **WHEN** an administrator starts effort review before the current month's last day without acknowledging that later entries will be blocked
- **THEN** the system does not start review and asks for the acknowledgement

#### Scenario: Administrator acknowledges early closing

- **WHEN** an administrator acknowledges the early closing and no effort blocker exists
- **THEN** the system starts effort review

### Requirement: Missing weekday visibility before closing

The system SHALL show administrators each required member's weekdays without a saved daily work log until the month's effort is confirmed, without treating them as blockers.

#### Scenario: Submitted member has missing weekdays

- **WHEN** an administrator opens an unconfirmed month in which a member has weekdays without a work log
- **THEN** the system names the member and dates, links to that member's month, and does not prevent review or confirmation because of them

### Requirement: Closing screen opens the month to close

The system SHALL open the previous month by default on the monthly closing screen while its effort is unconfirmed and it has required submitters, and otherwise SHALL open the current month.

#### Scenario: Previous month is unconfirmed

- **WHEN** an administrator opens the closing screen without selecting a month while the previous month is unconfirmed
- **THEN** the system opens the previous month

#### Scenario: Month is selected explicitly

- **WHEN** an administrator opens the closing screen with a valid month
- **THEN** the system opens that month
