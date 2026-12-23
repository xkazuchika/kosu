## ADDED Requirements

### Requirement: Closing guidance before archiving

The system SHALL explain, next to the archive control of an active project, that remaining effort should be entered and the last month's effort confirmed first, and SHALL show the project's months that have actual effort but unconfirmed effort closing. The guidance SHALL NOT block archiving.

#### Scenario: Project has unconfirmed months

- **WHEN** an administrator opens an active project whose actual effort includes a month that is not confirmed
- **THEN** the system shows the latest such months with links to their closing screens and still allows archiving

#### Scenario: Every month is confirmed

- **WHEN** all months with actual effort for the project are confirmed
- **THEN** the system lists no unconfirmed month
