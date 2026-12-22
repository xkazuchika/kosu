## ADDED Requirements

### Requirement: Recorded times use the workspace time zone

The system SHALL display recorded submission, return, closing, approval, and history times in the workspace time zone, to the minute.

#### Scenario: Recorded time crosses midnight

- **WHEN** a month was submitted at 15:05 UTC and the workspace time zone is Asia/Tokyo
- **THEN** the system shows the submission time as 00:05 on the following calendar date
