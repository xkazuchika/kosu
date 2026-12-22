## ADDED Requirements

### Requirement: Returned submission notice

The system SHALL show a member each of their own months that an administrator returned, until the month is submitted again or becomes protected.

#### Scenario: Member has a returned month

- **WHEN** a member with a returned draft month opens the dashboard
- **THEN** the system shows the month, the reason, and a link to that month's submission screen, even if the month is older than the previous month

#### Scenario: Returned month is the previous month

- **WHEN** the returned month is also the previous month
- **THEN** the system shows the returned notice instead of a second notice that the month is not submitted

#### Scenario: Member submits again

- **WHEN** the member submits the returned month again
- **THEN** the dashboard no longer shows the returned notice for that month

#### Scenario: Another member's return

- **WHEN** a non-administrator opens the dashboard while another member has a returned month
- **THEN** the system exposes neither that return nor its reason
