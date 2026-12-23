## ADDED Requirements

### Requirement: Administrator password recovery

The system SHALL provide a server-side command, documented for direct and Docker installations, that replaces an active administrator's password with a random temporary password without web access or email.

#### Scenario: Only administrator forgot the password

- **WHEN** an operator runs the command on the server with an active administrator's email address
- **THEN** the command prints a temporary password once, stores only its hash, and ends that administrator's existing sessions

#### Scenario: Target is not an active administrator

- **WHEN** the email is missing or does not belong to an active administrator
- **THEN** the command changes nothing and lists the active administrators' email addresses

#### Scenario: Database does not exist

- **WHEN** the configured data location has no database
- **THEN** the command fails without creating one
