## MODIFIED Requirements

### Requirement: Members without an entry today

The system SHALL show administrators the active members who have no work log for the workspace's current date, except on Saturdays and Sundays. Members whose start date is after today SHALL be excluded from the list and the member count unless they have a work log for today.

#### Scenario: Active member has not entered today

- **WHEN** an administrator opens the dashboard on a weekday and an active member who has started has no work log for today
- **THEN** the system shows that member's name with a link to that member's daily entry page for today

#### Scenario: Member has not started

- **WHEN** an active member's start date is after today and they have no work log for today
- **THEN** the system neither lists nor counts that member in today's input status

#### Scenario: Today is a weekend

- **WHEN** an administrator opens the dashboard on a Saturday or Sunday
- **THEN** the system lists no member as missing today's entry

#### Scenario: Member opens the dashboard

- **WHEN** a non-administrator opens the dashboard
- **THEN** the system exposes no other member's input status
