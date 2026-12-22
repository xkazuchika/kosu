## ADDED Requirements

### Requirement: Previous month closing reminder

The system SHALL keep the previous calendar month visible on the dashboard until its effort is confirmed, when that month has at least one required submitter.

#### Scenario: Member has not submitted the previous month

- **WHEN** a required member whose previous month is still draft and open opens the dashboard
- **THEN** the system states that the previous month is not submitted and links to that month's submission screen

#### Scenario: Administrator sees the team's previous month

- **WHEN** an administrator opens the dashboard while the previous month's effort is not confirmed
- **THEN** the system shows the submitted and required counts, links to members who remain draft, and links to that month's closing screen

#### Scenario: Nothing remains for the previous month

- **WHEN** the previous month's effort is confirmed, or no member was required to submit it
- **THEN** the dashboard shows no previous-month reminder

#### Scenario: Member's own work is complete

- **WHEN** a non-administrator has submitted the previous month but the month is not confirmed
- **THEN** the dashboard shows no previous-month reminder and exposes no other member's status
