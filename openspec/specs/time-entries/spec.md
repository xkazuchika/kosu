## Purpose

Define daily work logs, effort allocations, monthly bulk entry, and daily allocation plans.

## Requirements

### Requirement: Daily work log creation

The system SHALL allow authenticated members to record a daily work log with work date and total working hours as part of the unified daily entry submission.

#### Scenario: Member records daily working hours

- **WHEN** a member submits the daily entry form with a valid work date and positive total working hours
- **THEN** the system stores the daily work log for that member

#### Scenario: Invalid working hours are rejected

- **WHEN** a member submits the daily entry form with zero, negative, or otherwise invalid total working hours
- **THEN** the system rejects the submission and shows a validation error

#### Scenario: Working hours are no longer a separate prerequisite step

- **WHEN** a member submits allocation rows for a work date that has no saved work log yet
- **THEN** the system creates the work log and the allocations in the same submission instead of requiring a prior save

### Requirement: Time increment

The system SHALL validate working hours and allocated hours using 0.25 hour increments.

#### Scenario: Valid quarter-hour increment

- **WHEN** a member submits working hours or allocated hours such as 0.25, 0.5, 1.25, or 8.0
- **THEN** the system accepts the value if all other validation passes

#### Scenario: Invalid time increment

- **WHEN** a member submits working hours or allocated hours that are not divisible by 0.25 hours
- **THEN** the system rejects the value and shows a validation error

### Requirement: Effort allocation creation

The system SHALL allow authenticated members to allocate daily working hours across assigned active projects and optional active tasks.

#### Scenario: Member allocates daily effort

- **WHEN** a member submits an allocation with an assigned active project, valid optional task, positive allocated hours, and optional note
- **THEN** the system stores the allocation under that member's daily work log

#### Scenario: Unassigned project allocation is rejected

- **WHEN** a member submits an allocation for a project assigned to another member or not assigned to the member
- **THEN** the system rejects the allocation

#### Scenario: Member self-assigns before allocation

- **WHEN** a member self-assigns an existing active project before entering an allocation
- **THEN** the system allows that member to allocate effort to the newly assigned project

#### Scenario: Allocation captures cost rate snapshot

- **WHEN** the system stores an effort allocation
- **THEN** the system stores the member's current hourly cost rate snapshot for administrator-only cost reporting

### Requirement: Allocation balance

The system SHALL show allocated total and unallocated hours for each daily work log.

#### Scenario: Allocations match working hours

- **WHEN** a daily work log has allocated hours equal to total working hours
- **THEN** the system shows zero unallocated hours

#### Scenario: Allocations do not match working hours

- **WHEN** a daily work log has allocated hours less than or greater than total working hours
- **THEN** the system saves valid allocations and displays a warning with the unallocated or overallocated difference

### Requirement: Daily entry review

The system SHALL allow members to view their own daily work logs and allocations grouped by work date.

#### Scenario: Member views daily entries

- **WHEN** a member opens their timesheet for a selected date range
- **THEN** the system displays that member's daily work logs, allocations, allocated totals, and unallocated hours grouped by date

### Requirement: Filtered daily entry review

The system SHALL allow users to select a month when reviewing daily work logs and to show only work logs whose allocation total differs from total working hours.

#### Scenario: Member selects a work-log month

- **WHEN** a member selects a valid month in the daily work-log list
- **THEN** the system displays only that member's saved work logs in the selected month

#### Scenario: Member filters unbalanced work logs

- **WHEN** a member selects the unbalanced allocation status for a selected month
- **THEN** the system displays only saved work logs whose allocation total is not equal to total working hours

#### Scenario: Administrator filters selected member work logs

- **WHEN** an administrator selects a member, a valid month, and the unbalanced allocation status
- **THEN** the system displays only the selected member's unbalanced saved work logs for that month

### Requirement: Daily work log and allocation editing

The system SHALL allow members to edit and delete their own daily work logs and allocations without silently changing the project an existing allocation references.

#### Scenario: Member edits own work log

- **WHEN** a member updates their own daily work log or allocation with valid values
- **THEN** the system persists the updated work log or allocation

#### Scenario: Member deletes own allocation

- **WHEN** a member deletes their own allocation
- **THEN** the system removes the allocation from active timesheet and report totals

#### Scenario: Entry screen offers a no-longer-assignable project

- **WHEN** a member opens effort entry for a date containing an allocation whose project is archived or no longer assigned to that member
- **THEN** the system displays that project as a selectable option with its archived or unassigned state instead of omitting it

#### Scenario: Edit keeps an unassignable project

- **WHEN** a member updates allocated hours or notes for an existing allocation without changing its project, and that project is archived or no longer assigned
- **THEN** the system persists the update while keeping the original project association

#### Scenario: Implicit project change is rejected

- **WHEN** a submission would change an existing allocation to a project that is archived or not assigned to the member
- **THEN** the system rejects the change with a validation error instead of accepting a different project

#### Scenario: Task reference is preserved

- **WHEN** a member updates an existing allocation whose task is archived
- **THEN** the system keeps the original task association unless the submission explicitly selects a different active task

### Requirement: Administrative entry access

The system SHALL allow administrators to view, edit, and delete any member's daily work logs and allocations.

#### Scenario: Administrator edits another member entry

- **WHEN** an administrator updates another member's daily work log or allocation with valid values
- **THEN** the system persists the updated record

#### Scenario: Member attempts to edit another member entry

- **WHEN** a non-administrator attempts to edit another member's daily work log or allocation
- **THEN** the system denies the request

### Requirement: Cost fields hidden during entry

The system SHALL not display administrator-managed cost or financial metadata on non-administrator effort-entry screens.

#### Scenario: Member opens effort entry screen

- **WHEN** a non-administrator opens the effort-entry screen
- **THEN** the system displays working hours, assigned projects, tasks, allocated hours, and notes without administrator-only financial fields

### Requirement: Entry validation against archived work items

The system SHALL prevent new or updated active allocations from referencing archived projects or archived tasks.

#### Scenario: Archived project cannot receive new entry

- **WHEN** a member submits a new allocation for an archived project
- **THEN** the system rejects the allocation

#### Scenario: Historical archived project entry remains visible

- **WHEN** a project is archived after allocations already reference it
- **THEN** the system keeps those historical allocations visible with their original project association

### Requirement: Monthly work-log bulk entry

The system SHALL allow authenticated users to review and edit daily work-log total hours for a selected month in a calendar-like monthly view.

#### Scenario: Member views monthly work-log entry

- **WHEN** a member opens the monthly work-log entry view for a month
- **THEN** the system displays one row per day with date, weekday, total working hours, allocated total, variance, status, and a link to the daily detail screen

#### Scenario: Member saves multiple daily totals

- **WHEN** a member submits valid daily total working hours for multiple days in the selected month
- **THEN** the system creates or updates those daily work logs without changing existing project or task allocations

#### Scenario: Invalid monthly bulk hours are rejected

- **WHEN** a member submits negative values or values that do not use 0.25 hour increments from the monthly work-log entry view
- **THEN** the system rejects the submission and shows a validation error

### Requirement: Monthly work-log administrative access

The system SHALL allow administrators to use monthly work-log bulk entry for any selected member.

#### Scenario: Administrator edits another member month

- **WHEN** an administrator opens monthly work-log entry with a selected member and submits valid daily total working hours
- **THEN** the system creates or updates daily work logs for the selected member

#### Scenario: Non-administrator cannot select another member

- **WHEN** a non-administrator requests monthly work-log entry for another member
- **THEN** the system ignores or denies the selected member and only exposes the signed-in member's own work logs

### Requirement: Monthly work-log lock handling

The system SHALL respect monthly close state in daily and monthly work-log mutation paths.

#### Scenario: Protected month is read-only for member

- **WHEN** a non-administrator opens monthly work-log entry for an in-review or approved month
- **THEN** the system displays the state and prevents edits to daily work logs and allocations in that month

#### Scenario: Protected month is read-only for administrator

- **WHEN** an administrator opens or submits daily or monthly work-log edits for an in-review or approved month
- **THEN** the system rejects edits and requires reopening the month before correction

### Requirement: Monthly close cannot be bypassed

The system SHALL apply the monthly close guard to every route and service that can change selected-month work-log or allocation data.

#### Scenario: Monthly bulk entry targets protected month

- **WHEN** a user submits monthly work-log totals for an in-review or approved month
- **THEN** the system rejects the entire submission without partial updates

#### Scenario: Daily-plan copy targets protected month

- **WHEN** a user copies daily plans to actuals for an in-review or approved month
- **THEN** the system rejects the copy before creating work logs or allocations

#### Scenario: Import targets protected month

- **WHEN** an administrator commits an import containing month-scoped data for an in-review or approved month
- **THEN** the system rejects affected rows or the atomic import according to the existing import transaction policy and reports the protected month

### Requirement: Daily allocation plans

The system SHALL allow authenticated users to manage project-level daily allocation plans by member, project, date, and planned hours.

#### Scenario: Member creates own daily allocation plan

- **WHEN** a member saves a positive planned-hours value for an active assigned project on an unlocked date
- **THEN** the system stores a daily allocation plan for that member, project, and date

#### Scenario: Existing daily allocation plan is updated

- **WHEN** a user saves a positive planned-hours value for a member, date, and project combination that already has a daily allocation plan
- **THEN** the system updates the existing daily allocation plan instead of creating a duplicate row

#### Scenario: Empty cell removes plan

- **WHEN** a user saves an empty or zero planned-hours value for a member, date, and project combination with an existing daily allocation plan
- **THEN** the system deletes the daily allocation plan row

#### Scenario: Zero-hour plan is not stored

- **WHEN** a user saves an empty or zero planned-hours value for a member, date, and project combination without an existing daily allocation plan
- **THEN** the system stores no daily allocation plan row

### Requirement: Daily allocation plan uniqueness

The system SHALL keep at most one daily allocation plan for each member, plan date, and project combination.

#### Scenario: Duplicate daily allocation plan is submitted

- **WHEN** a user submits multiple values for the same member, plan date, and project
- **THEN** the system resolves them to one stored daily allocation plan row or rejects ambiguous duplicate input

### Requirement: Daily allocation plan validation

The system SHALL validate daily allocation plan values before saving.

#### Scenario: Positive quarter-hour value is accepted

- **WHEN** a user submits a positive planned-hours value divisible by 0.25 for an assigned active project and valid date
- **THEN** the system accepts the value if the member's daily planned total remains at or below 24 hours

#### Scenario: Invalid planned-hours value is rejected

- **WHEN** a user submits a negative, non-numeric, or non-quarter-hour planned-hours value
- **THEN** the system rejects the daily plan save and shows a validation error

#### Scenario: Daily planned total over 24 hours is rejected

- **WHEN** a user submits daily plan values whose positive planned-hours total exceeds 24 hours for a member and date
- **THEN** the system rejects the daily plan save and shows a validation error

#### Scenario: Date outside selected month is rejected

- **WHEN** a user submits a daily plan date outside the selected month
- **THEN** the system rejects the daily plan save and shows a validation error

### Requirement: Daily allocation plan project eligibility

The system SHALL allow daily allocation plans only for active projects assigned to the target member.

#### Scenario: Assigned active project is accepted

- **WHEN** a user saves a daily allocation plan for an active project assigned to the target member
- **THEN** the system accepts the project if all other validation passes

#### Scenario: Unassigned project is rejected

- **WHEN** a user submits a daily allocation plan for a project not assigned to the target member
- **THEN** the system rejects the daily plan save

#### Scenario: Archived project is rejected for new plan input

- **WHEN** a user submits a new or updated daily allocation plan for an archived project
- **THEN** the system rejects the daily plan save

### Requirement: Daily allocation plan access control

The system SHALL restrict daily allocation plan viewing and editing by role.

#### Scenario: Member views and edits own daily plans

- **WHEN** a member opens daily allocation planning
- **THEN** the system exposes only that member's own daily allocation plans and own assigned projects for editing

#### Scenario: Member attempts another member's daily plans

- **WHEN** a non-administrator requests or submits daily allocation plans for another member
- **THEN** the system denies or ignores the selected member and only exposes the signed-in member's own data

#### Scenario: Administrator edits selected member daily plans

- **WHEN** an administrator opens daily allocation planning for a selected member
- **THEN** the system exposes that selected member's daily allocation plans and assigned projects for editing

### Requirement: Daily allocation plan lock handling

The system SHALL prevent daily allocation plan changes and planned-to-actual copy for locked months.

#### Scenario: Locked month daily plans are read-only

- **WHEN** a user opens daily allocation planning for a locked month
- **THEN** the system displays the plans as read-only and prevents saving changes

#### Scenario: Locked month save is rejected server-side

- **WHEN** a user submits daily allocation plan changes for a locked month
- **THEN** the system rejects the save

#### Scenario: Locked month copy is rejected server-side

- **WHEN** a user requests planned-to-actual copy for a locked month
- **THEN** the system rejects the copy

### Requirement: Daily allocation plans copy to actuals

The system SHALL copy daily allocation plans into actual daily work logs and effort allocations only for dates up to the workspace's current date that have no existing actual allocations.

#### Scenario: Copy creates work log and allocations

- **WHEN** a user copies daily plans for a date with positive daily plan rows and no daily work log
- **THEN** the system creates a daily work log with total working hours equal to the date's planned total and creates one effort allocation per daily plan row

#### Scenario: Copy fills empty existing work log

- **WHEN** a user copies daily plans for a date with an existing daily work log and zero effort allocations
- **THEN** the system updates total working hours to the date's planned total and creates one effort allocation per daily plan row

#### Scenario: Copy skips date with actual allocations

- **WHEN** a user copies daily plans for a date whose daily work log already has one or more effort allocations
- **THEN** the system skips that date without changing total working hours or allocations

#### Scenario: Copy is idempotent

- **WHEN** a user runs copy after the same daily plans have already created actual allocations
- **THEN** the system skips those dates and does not duplicate allocations

#### Scenario: Copied allocations omit task

- **WHEN** the system creates effort allocations from daily allocation plans
- **THEN** each allocation references the planned project and planned hours without assigning a task

#### Scenario: Copy reports summary

- **WHEN** a planned-to-actual copy finishes
- **THEN** the system reports copied dates, created allocations, skipped dates with existing allocations, skipped future dates, and dates without plans

#### Scenario: Copy skips future dates

- **WHEN** a user copies daily plans for a month containing plans dated after the workspace's current date
- **THEN** the system creates no work logs or allocations for those dates, so planned work is not counted as actual effort

### Requirement: Monthly work-log bulk entry atomicity

The system SHALL apply all day totals of a monthly work-log bulk entry submission in a single transaction.

#### Scenario: Validation failure prevents partial saves

- **WHEN** a monthly bulk entry submission contains an invalid day value after one or more valid day values
- **THEN** the system rejects the submission without persisting any of the day totals

### Requirement: Zero-hour clearing in monthly bulk entry

The system SHALL let users clear a mistakenly entered daily total by submitting zero in monthly bulk entry when that day has no effort allocations.

#### Scenario: Zero clears a day without allocations

- **WHEN** a user submits zero total working hours for a date whose work log has no effort allocations
- **THEN** the system removes the daily work log for that date

#### Scenario: Zero is rejected for a day with allocations

- **WHEN** a user submits zero total working hours for a date whose work log has one or more effort allocations
- **THEN** the system rejects the value and shows an error directing the user to remove the allocations first

### Requirement: Planned-to-actual copy atomicity

The system SHALL apply a planned-to-actual copy for a month in a single transaction.

#### Scenario: Copy failure leaves no partial actuals

- **WHEN** a planned-to-actual copy encounters an error partway through creating work logs and allocations
- **THEN** no work logs or allocations from that copy are persisted

### Requirement: Unified daily entry form

The system SHALL let members record total working hours and every allocation row for a work date in a single form submission.

#### Scenario: Member saves the whole day at once

- **WHEN** a member submits the daily entry form with total working hours and one or more allocation rows
- **THEN** the system creates or updates the daily work log and creates, updates, and removes the submitted allocation rows together

#### Scenario: Blank new rows are offered for additional entries

- **WHEN** a member opens the daily entry form
- **THEN** the system renders several empty rows so additional allocations can be entered without an extra submission

#### Scenario: Empty rows are ignored

- **WHEN** a member submits rows that have no project and no allocated hours
- **THEN** the system ignores those rows without creating allocations or reporting an error

#### Scenario: Row is removed from the same form

- **WHEN** a member activates the remove control for an existing allocation row and submits
- **THEN** the system removes that allocation and leaves the remaining rows unchanged

#### Scenario: Invalid row prevents the whole submission

- **WHEN** a member submits the daily entry form containing any invalid row
- **THEN** the system rejects the entire submission, persists nothing, and reports the invalid row

### Requirement: Unallocated hours indicator

The system SHALL show how total working hours compare with allocated hours and SHALL NOT prefill allocation hours automatically.

#### Scenario: Hours remain unallocated

- **WHEN** allocated hours are less than total working hours
- **THEN** the system shows the unallocated remainder without prefilling any allocation row

#### Scenario: Allocations exceed total working hours

- **WHEN** allocated hours are greater than total working hours
- **THEN** the system shows the over-allocated amount

#### Scenario: Allocations match total working hours

- **WHEN** allocated hours equal total working hours
- **THEN** the system shows that the day is fully allocated

### Requirement: Daily entry save feedback

The system SHALL confirm a successful daily entry save with the number of saved allocation rows.

#### Scenario: Save succeeds

- **WHEN** a member submits a valid daily entry form
- **THEN** the system reports success including how many allocation rows were saved

#### Scenario: Validation fails

- **WHEN** a member submits an invalid daily entry form
- **THEN** the system reports the validation error without implying that anything was saved

### Requirement: Recently used project ordering

The system SHALL order the project options in daily effort entry so projects the member used most recently appear first.

#### Scenario: Recently used project sorts first

- **WHEN** a member opens daily effort entry after recording effort on a project
- **THEN** that project appears ahead of assigned projects the member has not used recently

#### Scenario: Never-used projects keep a stable order

- **WHEN** a member opens daily effort entry
- **THEN** projects without recent effort appear after recently used ones in a stable order

### Requirement: Interactive multi-row daily allocation entry

The system SHALL allow a user to add, edit, and remove multiple allocation rows in one daily-entry draft and submit the daily work log and final allocation set once.

#### Scenario: Member enters several projects before saving

- **WHEN** a member adds multiple assigned project rows with valid hours and submits the day
- **THEN** the system persists the daily total and all allocation changes atomically in one submission

#### Scenario: Member removes an existing row in the draft

- **WHEN** a member marks an existing allocation row for removal and saves a valid daily draft
- **THEN** the system removes that allocation as part of the same atomic submission

#### Scenario: Submission contains an invalid row

- **WHEN** any row in a daily draft has invalid hours or an ineligible project or task
- **THEN** the system rejects the whole submission without partially changing the work log or allocations

### Requirement: Live daily allocation balance

The daily-entry screen SHALL update allocated, unallocated, and overallocated hours from the unsaved draft as the user edits total working hours or allocation rows.

#### Scenario: Draft allocations equal actual working time

- **WHEN** the draft allocation sum equals the draft total working hours
- **THEN** the screen indicates that the day is fully allocated before submission

#### Scenario: Draft has remaining time

- **WHEN** the draft allocation sum is less than the draft total working hours
- **THEN** the screen shows the remaining number of hours and allows the user to assign the remainder to an eligible row

#### Scenario: Daily total differs from eight hours

- **WHEN** the user enters a valid daily total such as 5, 8, or 9.5 hours
- **THEN** the balance uses that entered actual total without enforcing an eight-hour default or ceiling

### Requirement: Project-scoped task choices

The daily and weekly entry screens SHALL offer only tasks belonging to the project selected on the same allocation row, while preserving referenced archived tasks on historical rows.

#### Scenario: Member selects a project

- **WHEN** a member chooses an active assigned project on a new allocation row
- **THEN** the task control offers only active tasks for that project

#### Scenario: Existing row references an archived task

- **WHEN** an existing allocation references an archived task
- **THEN** the screen keeps that task visible on the historical row unless the user explicitly changes it

### Requirement: Daily entry starting points

The system SHALL allow users to populate an unsaved daily-entry draft from the selected date's saved daily plan or from the most recent earlier workday with usable allocations.

#### Scenario: Member uses the selected date's plan

- **WHEN** a member requests a draft from a saved daily plan on a day without actual allocations
- **THEN** the screen populates project hours from the plan and lets the member review or edit them before saving

#### Scenario: Member copies the most recent usable workday

- **WHEN** a member requests a recent-workday draft on a day without actual allocations
- **THEN** the system finds the nearest earlier day with eligible allocations, skipping intervening days without allocations, and populates an editable draft

#### Scenario: Target day already has allocations

- **WHEN** a user requests a starting point for a day with saved actual allocations
- **THEN** the system does not overwrite those allocations implicitly

### Requirement: Weekly actual-effort entry

The system SHALL provide a weekly entry view with one column per date and reusable project, optional task, and optional note rows for entering actual allocations across the week.

#### Scenario: Member opens weekly entry

- **WHEN** a member selects a week
- **THEN** the system displays the seven dates from Monday through Sunday, each date's actual total working hours, allocation total, and editable allocation cells

#### Scenario: Member saves several days

- **WHEN** a member submits a valid weekly draft containing changes for several dates
- **THEN** the system persists all submitted daily work logs and allocations atomically

#### Scenario: Weekly submission includes an invalid day

- **WHEN** any changed date has invalid hours, an ineligible work item, or allocations that cannot be resolved safely
- **THEN** the system rejects the whole weekly submission and identifies the affected date without partial updates

#### Scenario: Weekly view targets a protected month

- **WHEN** any changed date belongs to an in-review or approved month
- **THEN** the system rejects the entire submission before changing any date

### Requirement: Entry navigation and preservation

The system SHALL make daily and weekly entry reachable from the primary actual-effort workflow and SHALL preserve unsaved draft values when server validation returns an error.

#### Scenario: User switches actual-entry mode

- **WHEN** a user opens actual-effort entry
- **THEN** the interface provides direct navigation between daily and weekly entry

#### Scenario: Server rejects a draft

- **WHEN** a daily or weekly submission fails validation
- **THEN** the screen shows the error and retains the submitted draft values for correction

### Requirement: Real calendar date validation

The system SHALL accept work dates and daily plan dates only when they are real Gregorian calendar dates in `YYYY-MM-DD` form and belong to the selected month where a month context is supplied.

#### Scenario: Impossible work date is rejected

- **WHEN** a user submits a daily or monthly-bulk effort write for a date such as `2026-02-31` or `2026-99-01`
- **THEN** the system rejects the write without storing or changing a work log or allocation

#### Scenario: Impossible daily plan date is rejected

- **WHEN** a user submits a daily allocation plan for a syntactically shaped but nonexistent calendar date
- **THEN** the system rejects the plan without storing or changing daily plan data

#### Scenario: Invalid weekly reference date is rejected

- **WHEN** a user opens or submits weekly effort entry with a nonexistent calendar reference date
- **THEN** the system rejects or replaces the invalid request context without deriving a different normalized week from that date

### Requirement: Daily effort upper bound

The system SHALL limit total working hours, every individual effort allocation, and the sum of active effort allocations for one member and work date to 24 hours while preserving warning-based balance handling within that limit.

#### Scenario: Total working hours over 24 are rejected

- **WHEN** a user submits total working hours greater than 24 through daily, weekly, or monthly-bulk entry
- **THEN** the system rejects the entire affected atomic submission without changing effort data

#### Scenario: Individual allocation over 24 is rejected

- **WHEN** a user submits an individual effort allocation greater than 24 hours
- **THEN** the system rejects the entry without storing the allocation

#### Scenario: Combined allocation total over 24 is rejected

- **WHEN** the submitted active allocation rows for one member and date total more than 24 hours
- **THEN** the system rejects the entry without partially changing that date

#### Scenario: Bounded imbalance remains allowed

- **WHEN** total working hours and total allocated hours are each at most 24 hours but do not match
- **THEN** the system saves otherwise valid values and displays the existing unallocated or overallocated warning

### Requirement: Cleared daily work log re-entry

The system SHALL allow a member/date combination cleared through zero-hour monthly bulk entry to be entered again without violating uniqueness or exposing the prior cleared row as active.

#### Scenario: Cleared day is entered again from monthly bulk entry

- **WHEN** a user clears a day with zero hours and later submits valid positive hours for the same member and date
- **THEN** the system stores one active work log for that member and date and displays the new hours

#### Scenario: Cleared day is entered again from daily entry

- **WHEN** a user clears a day and later saves a valid unified daily entry for the same member and date
- **THEN** the system stores the new active state without a uniqueness error and without restoring deleted allocations

#### Scenario: Re-entry remains atomic

- **WHEN** re-entering a cleared day includes an invalid allocation
- **THEN** the system leaves the day cleared and does not partially reactivate the work log

### Requirement: Actual effort writes invalidate monthly submission

The system SHALL return the target member/month submission to draft in the same transaction as any successful write that creates, updates, deletes, clears, reactivates, or copies actual work logs or effort allocations.

#### Scenario: Daily effort write invalidates submission

- **WHEN** a daily unified save, including one that removes allocation rows, succeeds for a submitted member/month
- **THEN** the target member/month becomes draft atomically with the effort change

#### Scenario: Weekly or monthly bulk write invalidates submission

- **WHEN** weekly entry or monthly total-hours entry successfully changes one or more dates in a submitted member/month
- **THEN** that member/month becomes draft atomically and other months in the same request are invalidated only when they receive successful writes

#### Scenario: Planned-to-actual copy invalidates submission

- **WHEN** copying daily plans creates or updates actual effort in a submitted member/month
- **THEN** the target member/month becomes draft in the copy transaction

#### Scenario: Planned effort alone does not invalidate submission

- **WHEN** a user changes a daily plan, monthly plan, or capacity without creating or changing actual effort
- **THEN** the actual-effort submission state remains unchanged

#### Scenario: Rejected effort write preserves submission

- **WHEN** an effort write is rejected by validation, authorization, or monthly-close protection
- **THEN** the target member/month submission state remains unchanged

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
