## ADDED Requirements

### Requirement: Member start date

The system SHALL let administrators set an optional start date for a member's effort entry and submission. When it is empty, the system SHALL use the member's registration date in the workspace time zone.

#### Scenario: Member is registered ahead of time

- **WHEN** an administrator creates a member with a start date in a later month
- **THEN** the system saves the date and does not expect entries or submissions from that member before it

#### Scenario: Start date is invalid

- **WHEN** an administrator submits a start date that is not a real calendar date
- **THEN** the system rejects the change and keeps the stored member data

#### Scenario: Start date reaches a protected month

- **WHEN** a start date would newly require the member's submission for a month whose effort or cost is in review, confirmed, or approved
- **THEN** the system rejects the change and identifies the month

### Requirement: Profile is reachable from every signed-in screen

The system SHALL link the signed-in member's name in the application header to their own profile.

#### Scenario: Member wants to change their password

- **WHEN** an authenticated member selects their name in the header
- **THEN** the system opens their own profile, where they can change their password
