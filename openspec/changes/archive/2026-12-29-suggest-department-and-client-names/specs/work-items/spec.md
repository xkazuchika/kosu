## ADDED Requirements

### Requirement: Client name suggestions

The system SHALL offer the distinct client names of all projects, including archived projects, as suggestions when an administrator creates or edits a project, while still accepting a name that is not suggested or an empty value.

#### Scenario: Administrator chooses an existing client

- **WHEN** an administrator opens the project creation or edit form and projects have client names
- **THEN** the client name field offers each distinct name once

#### Scenario: Client has only archived projects

- **WHEN** every project of a client is archived
- **THEN** the client name field still suggests that client

#### Scenario: Administrator enters a new client

- **WHEN** an administrator enters a client name that is not suggested and saves
- **THEN** the system stores that name and suggests it afterwards

### Requirement: Client name whitespace

The system SHALL remove leading and trailing whitespace from client names saved through project forms or CSV import, and SHALL store a name containing only whitespace as unset.

#### Scenario: Imported client has surrounding spaces

- **WHEN** an administrator imports a project CSV whose client name has leading or trailing spaces
- **THEN** the system stores the name without them
