## ADDED Requirements

### Requirement: Public entry screens

The system SHALL present a public landing page that offers exactly one next step based on setup state, and SHALL let visitors return to the landing page from the login and initial setup screens. The initial setup screen SHALL group workspace fields separately from administrator fields and show input constraints before submission.

#### Scenario: Visitor opens landing page before setup

- **WHEN** a visitor opens the landing page before any administrator exists
- **THEN** the system offers only the initial setup action and explains that no workspace exists yet
- **AND** the system does not offer a login action

#### Scenario: Visitor opens landing page after setup

- **WHEN** a visitor opens the landing page after an administrator exists
- **THEN** the system offers only the login action
- **AND** the system does not offer the initial setup action

#### Scenario: Visitor returns from an entry screen

- **WHEN** a visitor views the login or initial setup screen
- **THEN** the system provides a link back to the landing page

#### Scenario: Administrator fills in initial setup

- **WHEN** a visitor views the initial setup form
- **THEN** workspace name and timezone are grouped as workspace fields, and administrator name, email, and password are grouped as administrator fields
- **AND** the form shows a timezone example and the minimum password length before submission
