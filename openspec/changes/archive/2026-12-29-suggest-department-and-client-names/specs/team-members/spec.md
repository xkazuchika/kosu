## ADDED Requirements

### Requirement: Department name suggestions

The system SHALL offer the distinct department names of active members as suggestions when an administrator creates or edits a member, while still accepting a name that is not suggested or an empty value.

#### Scenario: Administrator chooses an existing department

- **WHEN** an administrator opens the member creation or edit form and active members have department names
- **THEN** the department field offers each distinct name once

#### Scenario: Administrator enters a new department

- **WHEN** an administrator enters a department name that is not suggested and saves
- **THEN** the system stores that name and offers it as a suggestion while an active member uses it

#### Scenario: Only inactive members use a department

- **WHEN** a department name belongs only to inactive members
- **THEN** the department field does not suggest it

#### Scenario: Non-administrator opens the member creation form

- **WHEN** a non-administrator requests the member creation screen
- **THEN** the system denies access and returns no department names

### Requirement: Department name whitespace

The system SHALL remove leading and trailing whitespace from department names saved through member forms or CSV import, and SHALL store a name containing only whitespace as unset.

#### Scenario: Imported department has surrounding spaces

- **WHEN** an administrator imports a member CSV whose department name has leading or trailing spaces
- **THEN** the system stores the name without them
