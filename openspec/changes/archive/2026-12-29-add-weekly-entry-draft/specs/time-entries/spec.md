## ADDED Requirements

### Requirement: Weekly entry starting point

The system SHALL let a user populate an unsaved weekly draft from the nearest earlier week that has usable actual allocations. It SHALL copy each source day's total working hours and allocated hours to the same weekday, and SHALL NOT change saved records until the user saves the week.

#### Scenario: Member drafts from the previous week

- **WHEN** a member requests a draft for a week whose previous week has usable allocations
- **THEN** the form shows the source projects and tasks as rows with hours on the same weekdays, and nothing is saved

#### Scenario: Previous week has no usable actuals

- **WHEN** the previous week has no usable allocations and an earlier week does
- **THEN** the system uses the nearest earlier week that has them

#### Scenario: Source week is identified

- **WHEN** a weekly draft is created
- **THEN** the screen states which week it came from, how many days received hours, and that the draft is not saved yet

#### Scenario: No earlier week is usable

- **WHEN** no earlier week has usable allocations
- **THEN** the screen explains this and keeps the current form values

### Requirement: Weekly draft fills only open days

The system SHALL add drafted hours only to dates up to the workspace's current date that have no saved allocations and no allocation hours entered in the form. It SHALL keep a total already saved or entered for such a date.

#### Scenario: Some days already have actuals

- **WHEN** a member requests a draft for a week in which some dates have saved allocations
- **THEN** those dates keep their saved values and only the remaining open dates receive hours

#### Scenario: Form has unsaved values

- **WHEN** a member has entered hours that are not saved and requests a draft
- **THEN** the entered values remain in the form and dates with entered allocation hours receive no drafted hours

#### Scenario: Day has only a total

- **WHEN** an open date has a total working time but no allocations
- **THEN** the draft adds allocation hours, keeps that total, and shows any difference in the daily balance

#### Scenario: Week includes future dates

- **WHEN** the week contains dates after the workspace's current date
- **THEN** those dates receive no hours

#### Scenario: No day is open

- **WHEN** every date in the week is in the future or already has allocation hours
- **THEN** the screen explains that there is no day to fill and keeps the current form values

### Requirement: Weekly draft content

The system SHALL combine source allocations with the same project and task into one row without a note, and SHALL exclude allocations whose project or task the target member can no longer use for new entries.

#### Scenario: Source allocations differ only by note

- **WHEN** source allocations for the same project and task have different notes
- **THEN** the draft has one row for them with their hours summed per day and an empty note

#### Scenario: Project or task is no longer available

- **WHEN** a source allocation uses an archived project, an archived task, or a project the member is no longer assigned to
- **THEN** the draft omits it, keeps the source day's total so the gap is visible on days that still have hours, and the screen states that some actuals were omitted

### Requirement: Weekly draft access and protection

The system SHALL apply the weekly entry access rules and monthly protection to weekly drafts.

#### Scenario: Administrator drafts for another member

- **WHEN** an administrator requests a draft on another member's week
- **THEN** the draft uses that member's actuals and assignments

#### Scenario: Member requests another member's draft

- **WHEN** a non-administrator requests a draft with another member's identifier
- **THEN** the system does not return that member's actuals

#### Scenario: Week touches a protected month

- **WHEN** a user requests a draft for a week containing a date in a protected month
- **THEN** the system rejects the request and leaves the week read-only

#### Scenario: Source week is in a protected month

- **WHEN** the source week belongs to a protected month and the target week does not
- **THEN** the system can create the draft because the source is only read
