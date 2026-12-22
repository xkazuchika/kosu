# Spec Delta

## ADDED Requirements

### Requirement: Daily planned-versus-actual report

The system SHALL provide a report that compares one member's daily allocation plans with that member's active actual effort allocations for each date of a selected month. Each date SHALL show its weekday, planned hours, actual hours, and variance (actual minus planned). The report SHALL be separate from the monthly planned-versus-actual report, which remains based on monthly plans.

#### Scenario: User reviews a past date

- **WHEN** a member planned 8 hours and allocated 6 hours on a past date and the report is opened for that month
- **THEN** that date shows 8 planned hours, 6 actual hours, and a variance of -2 hours

#### Scenario: Deleted effort is excluded

- **WHEN** a work log or effort allocation in the month has been deleted
- **THEN** its hours are not included in the actual hours, variance, or totals

#### Scenario: Monthly report keeps its basis

- **WHEN** a member's daily plan total differs from the monthly planned hours
- **THEN** the monthly planned-versus-actual report still uses the monthly planned hours
- **AND** the daily report states that it uses daily plans, so the two planned totals can differ

#### Scenario: Invalid month

- **WHEN** the report is requested without a month or with an invalid month
- **THEN** the report uses the current month in the workspace time zone

### Requirement: Daily comparison project breakdown

The daily planned-versus-actual report SHALL show, for each date, the planned hours, actual hours, and variance of every project that has a daily plan or active actual effort on that date. Multiple allocations to the same project on a date SHALL be combined.

#### Scenario: Totals match but projects differ

- **WHEN** a member planned 8 hours on project A and recorded 4 hours on project A and 4 hours on project B
- **THEN** the date shows a variance of 0 hours
- **AND** the breakdown shows -4 hours for project A and +4 hours for project B

#### Scenario: Several tasks in one project

- **WHEN** a member recorded 2 hours and 3 hours on different tasks of the same project on a date
- **THEN** the breakdown shows 5 actual hours for that project

#### Scenario: Archived project appears in history

- **WHEN** a date has a plan or actual effort on a project that is now archived
- **THEN** the breakdown keeps its hours and identifies the project as archived

### Requirement: Dates not yet due for comparison

The daily planned-versus-actual report SHALL compare a date only when it is before today in the workspace time zone or has active actual effort allocations. Other dates SHALL show their planned hours as upcoming, without a variance, and SHALL be excluded from the comparison totals.

#### Scenario: Future plan is not a shortfall

- **WHEN** a member has 8 planned hours and no actual effort on a date after today
- **THEN** the date is shown as upcoming without a variance
- **AND** the 8 hours are counted in the upcoming planned total, not in the compared planned total

#### Scenario: Today before and after entry

- **WHEN** a member has planned hours for today and has not allocated any actual effort
- **THEN** today is shown as upcoming
- **AND** once actual effort is allocated for today, today is compared and included in the comparison totals

### Requirement: Daily comparison totals

The daily planned-versus-actual report SHALL show the planned total, actual total, and variance across the compared dates, together with the upcoming planned total. Compared and upcoming planned totals SHALL add up to the member's daily planned total for the month.

#### Scenario: Current month is in progress

- **WHEN** a member has 80 planned hours and 76 actual hours on compared dates and 72 planned hours on upcoming dates
- **THEN** the report shows 80 planned hours, 76 actual hours, and a variance of -4 hours
- **AND** it shows 72 upcoming planned hours separately

### Requirement: Daily comparison attention states

The daily planned-versus-actual report SHALL identify, with text and not color alone, compared dates that have a daily plan but no work log, dates whose total working hours differ from their allocated hours, and compared dates that have actual effort but no daily plan. Each date SHALL link to the daily effort entry page for the same member and date.

#### Scenario: Planned date has no work log

- **WHEN** a past date has planned hours and no active work log
- **THEN** the date is identified as having no actual entry

#### Scenario: Working hours are not fully allocated

- **WHEN** a date has 8 total working hours and 7.5 allocated hours
- **THEN** the date shows 7.5 actual hours and identifies a 0.5-hour difference from the total working hours

#### Scenario: Work was not planned

- **WHEN** a date has 4 actual hours and no daily plan
- **THEN** the date is identified as having no plan
- **AND** its +4 hours are included in the variance total

#### Scenario: Administrator opens a member's date

- **WHEN** an administrator follows a date link while viewing another member's report
- **THEN** the daily effort entry page opens for that member and date

### Requirement: Daily comparison without daily plans

The daily planned-versus-actual report SHALL show an empty state instead of the comparison when the member has no daily plans in the selected month, because daily planning is optional. The empty state SHALL explain this and link to daily planning and to the monthly planned-versus-actual report for the same month.

#### Scenario: Member uses only monthly plans

- **WHEN** a member has monthly plans and actual effort but no daily plans in the selected month
- **THEN** the report shows the empty state and does not present the actual effort as a variance
- **AND** the user can open daily planning or the monthly planned-versus-actual report for that month

### Requirement: Daily comparison access

The daily planned-versus-actual report SHALL require authentication. Non-administrators SHALL see only their own data. Administrators SHALL be able to select any member, including inactive members, and inactive members SHALL be identified as such. The report SHALL be read-only, remain available for protected months with their closing state shown, and expose no financial values.

#### Scenario: Member requests another member

- **WHEN** a non-administrator supplies another member's identifier
- **THEN** the report shows only the authenticated member's own data

#### Scenario: Administrator selects a member

- **WHEN** an administrator selects a member and month
- **THEN** the report shows that member's daily comparison for that month

#### Scenario: Unknown member

- **WHEN** an administrator requests a member that does not exist
- **THEN** the system responds with a not-found error

#### Scenario: Month is closed

- **WHEN** a user opens the report for a month whose effort is in review or confirmed
- **THEN** the report displays the comparison and the closing state

#### Scenario: Financial values are absent

- **WHEN** any user opens the report
- **THEN** neither the page nor the data sent to the browser includes hourly cost, revenue, budget amounts, or profit

### Requirement: Daily comparison navigation

The system SHALL provide the daily planned-versus-actual report in the analysis group of the application navigation for all authenticated users, and SHALL link the monthly and daily planned-versus-actual reports to each other for the same month.

#### Scenario: User opens the report from navigation

- **WHEN** an authenticated user opens the application navigation on a desktop or mobile screen
- **THEN** the analysis group includes the daily planned-versus-actual report
- **AND** only that item is marked as current while the report is open

#### Scenario: User moves between monthly and daily views

- **WHEN** a user follows the link from the monthly report for a selected month
- **THEN** the daily report opens for the same month
