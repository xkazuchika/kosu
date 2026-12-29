## Purpose

Define team member account, role, department, and administrator-managed metadata behavior.

## Requirements

### Requirement: Local member accounts

The system SHALL support local member accounts with name, email address, password credential, role, active status, optional department name, and administrator-only hourly cost rate.

#### Scenario: Administrator creates member

- **WHEN** an administrator creates a member with name, unique email, role, temporary password, optional department name, and optional hourly cost rate
- **THEN** the system stores the member account and allows that member to sign in

#### Scenario: Duplicate email is rejected

- **WHEN** an administrator creates or updates a member using an email already assigned to another member
- **THEN** the system rejects the request

### Requirement: Password login

The system SHALL authenticate active members using email and password.

#### Scenario: Valid login succeeds

- **WHEN** an active member submits a valid email and password
- **THEN** the system creates a session and opens the application

#### Scenario: Invalid login fails

- **WHEN** a login request has an unknown email, wrong password, or inactive member
- **THEN** the system rejects the login without revealing which field was incorrect

### Requirement: Session logout

The system SHALL allow authenticated members to end their current session.

#### Scenario: Member logs out

- **WHEN** an authenticated member chooses logout
- **THEN** the system invalidates the current session and returns the member to the login screen

### Requirement: Member roles

The system SHALL provide administrator and member roles.

#### Scenario: Administrator manages members

- **WHEN** an administrator opens member management
- **THEN** the system allows creating, editing, activating, and deactivating member accounts

#### Scenario: Member cannot manage members

- **WHEN** a non-administrator attempts to manage member accounts
- **THEN** the system denies the request

### Requirement: Cost rate visibility

The system SHALL restrict member hourly cost rates to administrators, including in data sent to the browser that is not displayed.

#### Scenario: Administrator views cost rate

- **WHEN** an administrator opens member management
- **THEN** the system displays and allows editing of member hourly cost rates

#### Scenario: Member cannot view cost rate

- **WHEN** a non-administrator opens their own profile or time-entry screen
- **THEN** the system does not display hourly cost rate fields or derived cost values

#### Scenario: Screen data excludes cost rates

- **WHEN** a non-administrator opens any screen available to them
- **THEN** the data sent for that screen contains neither current hourly cost rates nor the rates stored with planned or actual effort

### Requirement: Self profile

The system SHALL allow authenticated members to update their own display name and password.

#### Scenario: Member updates own profile

- **WHEN** a member saves a new display name or valid new password for their own account
- **THEN** the system persists the profile change

#### Scenario: Member attempts role escalation

- **WHEN** a non-administrator attempts to change their own role
- **THEN** the system denies the request

#### Scenario: Member attempts cost update

- **WHEN** a non-administrator attempts to change their own department or hourly cost rate
- **THEN** the system denies the request

### Requirement: Login brute-force protection

The system SHALL mitigate password guessing by equalizing authentication timing across known and unknown emails and by limiting repeated failed login attempts per email address, regardless of the client address reported with the request.

#### Scenario: Unknown email timing matches known email

- **WHEN** a login request uses an email address that does not exist
- **THEN** the system performs a comparable password hashing workload before responding so that response timing does not reveal whether the account exists

#### Scenario: Repeated failures are throttled

- **WHEN** login attempts for an email address reach the failure threshold within a time window, whether sent one by one or at the same time
- **THEN** the system rejects subsequent attempts for that email address with a throttling response and an explanation until the window passes

#### Scenario: Other members can still sign in

- **WHEN** attempts for one email address are being throttled
- **THEN** members with other email addresses can sign in

#### Scenario: Throttling is lifted

- **WHEN** a member signs in successfully or an administrator sets a new password for that member
- **THEN** the system starts counting failed attempts for that email address from zero

### Requirement: Session invalidation on password change

The system SHALL invalidate sessions for a member when their password is changed.

#### Scenario: Self password change keeps only current session

- **WHEN** a member changes their own password
- **THEN** the system invalidates all sessions issued for that member before the change except the current session

#### Scenario: Administrator password reset ends member sessions

- **WHEN** an administrator changes another member's password
- **THEN** the system invalidates all sessions issued for that member

### Requirement: Last active administrator protection

The system SHALL prevent disabling or demoting the last active administrator account.

#### Scenario: Disabling last active administrator is rejected

- **WHEN** an administrator disables or demotes the only active administrator account
- **THEN** the system rejects the change and keeps the account active with the administrator role

#### Scenario: Demotion succeeds while other administrators remain

- **WHEN** an administrator disables or demotes an account while at least one other active administrator account remains
- **THEN** the system applies the change

### Requirement: Hourly cost rate value validation

The system SHALL accept an administrator-managed member hourly cost rate only when it is empty or a non-negative safe integer amount in yen.

#### Scenario: Valid hourly cost rate is saved

- **WHEN** an administrator creates or updates a member with an empty, zero, or positive safe integer hourly cost rate
- **THEN** the system stores the empty value as unset or stores the supplied integer amount

#### Scenario: Invalid hourly cost rate is rejected

- **WHEN** an administrator submits a negative, fractional, non-numeric, non-finite, or unsafe-integer hourly cost rate
- **THEN** the system rejects the member write and preserves the previously stored member data

#### Scenario: Invalid rate cannot create a cost snapshot

- **WHEN** a member write containing an invalid hourly cost rate is rejected
- **THEN** later planned or actual effort cannot capture that invalid value as a cost-rate snapshot

### Requirement: Member maintenance impact guidance

The system SHALL explain before member deactivation that login becomes unavailable while recorded effort is retained. Before saving member edits, it SHALL explain that current member names, departments, and operation permissions are reflected in historical effort reports without fixing historical affiliation or changing saved cost snapshots. Member management SHALL label account roles as 操作権限, with 管理者 and メンバー values, separately from project assignment roles.

#### Scenario: Administrator considers deactivation

- **WHEN** an administrator views the deactivation control for a member
- **THEN** the page explains the login restriction and preservation of recorded effort before the control is submitted
- **AND** the existing last-active-administrator protection remains enforced

#### Scenario: Administrator changes department

- **WHEN** an administrator edits a member's department, name, or operation permission
- **THEN** the page explains before saving that historical effort reports refer to current member master values
- **AND** the page does not imply that such changes rewrite recorded hours or saved cost snapshots

#### Scenario: Role label is unambiguous

- **WHEN** an administrator views member list, creation, or editing screens
- **THEN** the account-role field is labeled 操作権限 and is not presented as a project assignment role

### Requirement: Member start date

The system SHALL let administrators set an optional start date for a member's effort entry and submission. When it is empty, the system SHALL use the member's registration date in the workspace time zone.

#### Scenario: Member is registered ahead of time

- **WHEN** an administrator creates a member with a start date in a later month
- **THEN** the system saves the date and does not expect entries or submissions from that member before it

#### Scenario: Start date is invalid

- **WHEN** an administrator submits a start date that is not a real calendar date
- **THEN** the system rejects the change and keeps the stored member data

#### Scenario: Start date reaches a protected month

- **WHEN** a start date would newly require the member's submission for a month whose effort or cost is in review, confirmed, or approved
- **THEN** the system rejects the change and identifies the month

### Requirement: Profile is reachable from every signed-in screen

The system SHALL link the signed-in member's name in the application header to their own profile.

#### Scenario: Member wants to change their password

- **WHEN** an authenticated member selects their name in the header
- **THEN** the system opens their own profile, where they can change their password

### Requirement: Department name suggestions

The system SHALL offer the distinct department names of active members as suggestions when an administrator creates or edits a member, while still accepting a name that is not suggested or an empty value.

#### Scenario: Administrator chooses an existing department

- **WHEN** an administrator opens the member creation or edit form and active members have department names
- **THEN** the department field offers each distinct name once

#### Scenario: Administrator enters a new department

- **WHEN** an administrator enters a department name that is not suggested and saves
- **THEN** the system stores that name and offers it as a suggestion while an active member uses it

#### Scenario: Only inactive members use a department

- **WHEN** a department name belongs only to inactive members
- **THEN** the department field does not suggest it

#### Scenario: Non-administrator opens the member creation form

- **WHEN** a non-administrator requests the member creation screen
- **THEN** the system denies access and returns no department names

### Requirement: Department name whitespace

The system SHALL remove leading and trailing whitespace from department names saved through member forms or CSV import, and SHALL store a name containing only whitespace as unset.

#### Scenario: Imported department has surrounding spaces

- **WHEN** an administrator imports a member CSV whose department name has leading or trailing spaces
- **THEN** the system stores the name without them
