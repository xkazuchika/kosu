## MODIFIED Requirements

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
