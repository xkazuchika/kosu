## ADDED Requirements

### Requirement: Department filter choices

The effort report SHALL let administrators choose the department filter from the distinct department names of all members, including inactive members, with a choice for all departments. It SHALL NOT expose department choices to non-administrators.

#### Scenario: Administrator chooses a department

- **WHEN** an administrator opens the effort report
- **THEN** the department filter lists each current department name once and defaults to all departments

#### Scenario: Department has only inactive members

- **WHEN** every member of a department is inactive
- **THEN** the filter still lists that department so past effort can be reviewed

#### Scenario: Applied department is no longer in use

- **WHEN** an administrator opens a saved report address whose department name no member currently has
- **THEN** the filter shows that name as selected and the report and CSV remain filtered by it

#### Scenario: Member opens the report

- **WHEN** a non-administrator opens the effort report
- **THEN** the page contains no department filter and returns no department choices
