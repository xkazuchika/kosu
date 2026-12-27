# Spec Delta

## ADDED Requirements

### Requirement: Automatic daily backup

When started through a documented startup path, the system SHALL create one verified, consistent backup per calendar date in the workspace time zone, unless the operator turned automatic backups off. It SHALL do so while the application keeps serving requests, in the format the documented restore command accepts.

#### Scenario: Application starts on a date without a backup

- **WHEN** the application becomes ready and no automatic backup exists for the current workspace date
- **THEN** the system creates and verifies a backup without operator action

#### Scenario: Application keeps running past midnight

- **WHEN** the application is running and the workspace date changes
- **THEN** the system creates that date's backup within about one hour

#### Scenario: Application restarts on the same date

- **WHEN** the application restarts and that date's automatic backup already exists
- **THEN** the system does not create another one

#### Scenario: Initial setup is not complete

- **WHEN** the workspace has not been created
- **THEN** the system creates no automatic backup and reports no failure

#### Scenario: Automatic backup is restored

- **WHEN** an operator passes an automatic backup to the documented restore command of the same application version
- **THEN** the restored database passes verification and contains the data recorded when the backup was made

### Requirement: Automatic backup failure isolation

The system SHALL keep serving requests when an automatic backup fails, SHALL log the reason without secrets, and SHALL try again within about one hour. An interrupted or unverified backup SHALL NOT be presented as a usable backup.

#### Scenario: Destination cannot be written

- **WHEN** an automatic backup is due and the destination is missing or not writable
- **THEN** the application remains available, the failure is logged, and existing backups are unchanged

#### Scenario: Application stops during a backup

- **WHEN** the application stops before an automatic backup is verified
- **THEN** the incomplete output is not counted as a backup and that date's backup is created after the next start

### Requirement: Automatic backup retention

After a new automatic backup is verified, the system SHALL keep the 14 most recent automatic backups and the last automatic backup of each of the 12 most recent calendar months, and SHALL delete older automatic backups. It SHALL NOT delete anything it did not create as an automatic backup of the same data directory.

#### Scenario: Older daily backups exceed the retention

- **WHEN** a new automatic backup is verified and an automatic backup is neither among the 14 most recent nor the last of a retained month
- **THEN** the system deletes that automatic backup

#### Scenario: Manual backup is in the same folder

- **WHEN** retention runs and the folder also contains a manual backup, another installation's backup, or unrelated files
- **THEN** the system leaves them unchanged

#### Scenario: New backup fails

- **WHEN** an automatic backup fails
- **THEN** the system deletes no existing backup

#### Scenario: Application was stopped for a long period

- **WHEN** the application starts after several weeks without running and creates a new backup
- **THEN** the most recent earlier backups remain because retention counts backups rather than elapsed days

### Requirement: Automatic backup configuration

The system SHALL let operators turn automatic backups off and choose their destination through documented optional configuration. When omitted, automatic backups SHALL be on and stored inside the persistent data directory.

#### Scenario: Configuration is omitted

- **WHEN** an existing installation is updated without changing its configuration
- **THEN** automatic backups run and are stored under the persistent data directory

#### Scenario: Operator turns automatic backups off

- **WHEN** the operator sets the documented option to off and starts the application
- **THEN** the system creates and deletes no automatic backups and shows no missing-backup warning

#### Scenario: Chosen destination does not exist

- **WHEN** the configured destination folder does not exist, for example because an external drive is disconnected
- **THEN** the system treats the backup as failed and does not create the folder

#### Scenario: Option has an unknown value

- **WHEN** the on/off option has a value other than the documented ones
- **THEN** startup stops with a message naming the option and its valid values

### Requirement: Automatic backup status

The system SHALL show administrators on the settings screen whether automatic backups are on, the last successful time in the workspace time zone, the destination, the number retained, and the latest failure when it is newer than the last success.

#### Scenario: Administrator reviews backup status

- **WHEN** an administrator opens the settings screen after a successful automatic backup
- **THEN** the screen shows the last successful time, the destination, and the number retained

#### Scenario: Application was started without automatic backup support

- **WHEN** no automatic backup status has been recorded for the data directory
- **THEN** the settings screen states that automatic backups are not running and points to the operations guide

#### Scenario: Status is not public

- **WHEN** a non-administrator or an unauthenticated client uses the application or the health endpoint
- **THEN** the system exposes no backup time, location, or failure

## MODIFIED Requirements

### Requirement: Backup schedule guidance

The system documentation SHALL explain when automatic backups are made and how long they are kept, and SHALL recommend a manual backup before updates, storing a copy away from the application host, and periodically rehearsing a restore. It SHALL state which backups are never deleted automatically.

#### Scenario: Operator plans backups

- **WHEN** an operator opens the operations guide
- **THEN** the guide gives the automatic schedule and retention, and a recommended retention period for month-end and pre-update backups

#### Scenario: Operator protects against host failure

- **WHEN** an operator reads the automatic backup section
- **THEN** the guide states that the default destination is on the same storage as the database and explains how to choose another one for direct and Docker installations
