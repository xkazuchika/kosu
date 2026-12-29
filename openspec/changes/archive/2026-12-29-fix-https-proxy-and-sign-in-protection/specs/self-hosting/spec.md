## ADDED Requirements

### Requirement: HTTPS reverse proxy access

The system SHALL accept form submissions from the HTTPS origin configured as the public URL when it runs behind a TLS-terminating reverse proxy, and SHALL keep rejecting submissions from other origins.

#### Scenario: Member signs in through the proxy

- **WHEN** the operator configures the public URL and a member signs in or saves a form through that HTTPS URL
- **THEN** the system processes the submission even though the proxy forwards it to the application over HTTP

#### Scenario: Another site submits a form

- **WHEN** a form submission carries an origin that is neither the application's own origin nor the configured public URL
- **THEN** the system rejects the submission without running the action

#### Scenario: Public URL is omitted

- **WHEN** the operator omits the public URL
- **THEN** the system accepts submissions only from the origin on which the application itself is reached

#### Scenario: Public URL is invalid

- **WHEN** the configured public URL is not a plain HTTPS origin, for example because it uses HTTP, contains a path, or contains a wildcard
- **THEN** the system stops startup before migrating the database and explains the expected form
