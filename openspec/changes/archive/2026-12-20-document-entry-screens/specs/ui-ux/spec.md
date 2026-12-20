## ADDED Requirements

### Requirement: Error page guidance

The system SHALL explain errors in Japanese with a next step instead of showing only a status code.

#### Scenario: Visitor opens a missing page

- **WHEN** a visitor opens a URL that does not match any page
- **THEN** the system responds with status 404, states in Japanese that the page was not found, suggests checking the URL, and links to the landing page

#### Scenario: Unexpected error occurs

- **WHEN** a page fails with an unexpected error
- **THEN** the system states in Japanese that the request could not be completed, suggests retrying later or contacting an administrator, and links to the landing page
- **AND** the page does not display internal error details
