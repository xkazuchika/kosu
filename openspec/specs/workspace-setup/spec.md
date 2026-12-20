## Purpose

Define initial workspace setup and first administrator onboarding behavior.

## Requirements

### Requirement: Initial setup state

The system SHALL require initial workspace setup when no administrator account exists.

#### Scenario: Fresh installation opens setup

- **WHEN** a visitor opens the application before any administrator exists
- **THEN** the system displays the initial setup flow instead of the login screen

#### Scenario: Setup is unavailable after administrator creation

- **WHEN** an administrator account already exists
- **THEN** the system prevents access to the initial setup flow

### Requirement: Workspace creation

The system SHALL create a single workspace during initial setup with a display name and default timezone.

#### Scenario: Administrator completes workspace setup

- **WHEN** the setup form is submitted with a workspace name, timezone, administrator name, email, and valid password
- **THEN** the system creates the workspace and first administrator account

#### Scenario: Required setup fields are missing

- **WHEN** the setup form is submitted without required workspace or administrator fields
- **THEN** the system rejects the setup and shows validation errors

### Requirement: Workspace settings

The system SHALL allow administrators to view and update workspace display name and default timezone.

#### Scenario: Administrator updates workspace settings

- **WHEN** an administrator saves a new workspace name or timezone
- **THEN** the system persists the updated workspace settings

#### Scenario: Non-administrator attempts settings update

- **WHEN** a non-administrator attempts to update workspace settings
- **THEN** the system denies the request

### Requirement: Authenticated application access

The system SHALL require authentication for all application pages after initial setup is complete.

#### Scenario: Unauthenticated visitor opens app page

- **WHEN** an unauthenticated visitor opens an application page after setup
- **THEN** the system redirects the visitor to the login screen

#### Scenario: Authenticated member opens app page

- **WHEN** an authenticated member opens an application page
- **THEN** the system displays the requested page according to that member's role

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
