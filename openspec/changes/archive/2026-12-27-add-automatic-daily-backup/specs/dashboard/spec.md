# Spec Delta

## ADDED Requirements

### Requirement: Automatic backup warning

The system SHALL warn administrators on the dashboard when automatic backups are on and none has succeeded in the last 48 hours, with a link to the settings screen.

#### Scenario: Backups have stopped succeeding

- **WHEN** an administrator opens the dashboard and the last successful automatic backup is more than 48 hours old
- **THEN** the system shows the last successful time and links to the settings screen

#### Scenario: No backup has succeeded since setup

- **WHEN** an administrator opens the dashboard more than 48 hours after the workspace was created and no automatic backup has ever succeeded
- **THEN** the system states that no automatic backup has been made and links to the settings screen

#### Scenario: Backups are current or turned off

- **WHEN** the last automatic backup succeeded within 48 hours, or automatic backups are off or not supported by the way the application was started
- **THEN** the dashboard shows no backup warning

#### Scenario: Member opens the dashboard

- **WHEN** a non-administrator opens the dashboard
- **THEN** the system shows no backup information
