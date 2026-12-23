## ADDED Requirements

### Requirement: Earlier unapproved months are visible

The system SHALL show a non-blocking warning when reviewing a month's cost if an earlier month has actual effort but its cost is not approved. Once any month has been approved, months before the first ever approved month SHALL be excluded.

#### Scenario: Earlier month is not approved

- **WHEN** an administrator reviews an unapproved month while an earlier month with actual effort is not approved
- **THEN** the system lists the earlier months, links to the oldest one, and still allows approval

#### Scenario: Cost approval started midway

- **WHEN** months with actual effort precede the first month that was ever approved
- **THEN** the system does not warn about those months

#### Scenario: Earlier month was reopened

- **WHEN** a previously approved earlier month has been reopened and is not approved again
- **THEN** the system warns about that month
