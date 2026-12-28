## Purpose

Define project, assignment, task, and lightweight project-financial planning boundaries.

## Requirements

### Requirement: Project management

The system SHALL allow administrators to create, update, archive, and list projects with unique project code, name, project type, optional client name, and optional description.

#### Scenario: Administrator creates project

- **WHEN** an administrator creates a project with a unique project code, name, project type, optional client name, and optional description
- **THEN** the system stores the project as active

#### Scenario: Duplicate project code is rejected

- **WHEN** an administrator creates or updates a project using a code already assigned to another project
- **THEN** the system rejects the request

### Requirement: Project type

The system SHALL classify projects as billable, internal, or non-billable.

#### Scenario: Administrator selects project type

- **WHEN** an administrator creates or updates a project
- **THEN** the system requires a project type of billable, internal, or non-billable

#### Scenario: Administrator archives project

- **WHEN** an administrator archives a project
- **THEN** the system prevents new time entries for that project while preserving historical entries

### Requirement: Project visibility

The system SHALL allow administrators to view all projects and non-administrators to view active projects assigned to them.

#### Scenario: Member views assigned active projects

- **WHEN** an authenticated member opens the project list
- **THEN** the system displays active project codes and names assigned to that member and available for effort allocation

#### Scenario: Member views archived project history

- **WHEN** a time entry references an archived project
- **THEN** the system still displays the archived project name in historical views

### Requirement: Project assignments

The system SHALL allow administrators to assign active members to active projects with an optional assignment role.

#### Scenario: Administrator assigns member to project

- **WHEN** an administrator assigns an active member to an active project with an optional assignment role
- **THEN** the system allows that member to allocate effort and monthly planned hours to that project and stores the assignment role

#### Scenario: Administrator removes project assignment

- **WHEN** an administrator removes a member's project assignment
- **THEN** the system prevents new effort allocations for that member and project while preserving historical plans and actuals

#### Scenario: Member attempts unassigned project entry

- **WHEN** a non-administrator attempts to allocate effort to an unassigned project
- **THEN** the system denies the request

#### Scenario: Administrator updates assignment role

- **WHEN** an administrator changes a member's assignment role for a project
- **THEN** the system uses the updated role for future monthly plans and reports while preserving historical plan and allocation records

### Requirement: Project self-assignment

The system SHALL allow authenticated members to assign only themselves to existing active projects.

#### Scenario: Member self-assigns active project

- **WHEN** a member searches for an existing active project that is not assigned to them and chooses self-assignment
- **THEN** the system creates an assignment for that member and project with source self-assigned

#### Scenario: Member self-assigns archived project

- **WHEN** a member attempts to self-assign an archived project
- **THEN** the system denies the request

#### Scenario: Member self-assigns another member

- **WHEN** a non-administrator attempts to assign another member to a project
- **THEN** the system denies the request

#### Scenario: Member self-assignment preserves master data

- **WHEN** a member self-assigns an existing active project
- **THEN** the system does not allow the member to change project name, code, type, client, or other administrator-managed fields

### Requirement: Assignment source visibility

The system SHALL expose assignment source to administrators.

#### Scenario: Administrator views self-assigned project

- **WHEN** an administrator opens assignment management or dashboard alerts
- **THEN** the system identifies assignments created by member self-assignment

### Requirement: Task management

The system SHALL allow administrators to manage tasks within projects.

#### Scenario: Administrator creates task

- **WHEN** an administrator creates a task with a name under an active project
- **THEN** the system stores the task as active and selectable for that project

#### Scenario: Administrator archives task

- **WHEN** an administrator archives a task
- **THEN** the system prevents new time entries for that task while preserving historical entries

### Requirement: Task selection

The system SHALL require each effort allocation to reference an active assigned project and MAY reference an active task within that project.

#### Scenario: Member selects project task

- **WHEN** a member creates an effort allocation and selects a task
- **THEN** the system accepts only tasks that belong to the selected project and are active

#### Scenario: Member omits task

- **WHEN** a member creates an effort allocation for an active assigned project without selecting a task
- **THEN** the system accepts the entry as project-level effort

### Requirement: Project financial planning roadmap boundary

The system SHALL support administrator-managed project contract revenue, labor cost budget, planned labor cost, actual labor cost, and direct-labor margin visibility for project tracking.

#### Scenario: Administrator configures project financial baseline

- **WHEN** an administrator creates or updates a project
- **THEN** the system allows separate optional contract revenue and labor cost budget records before financial review

#### Scenario: Project financial scope stays lightweight

- **WHEN** project financial planning is used
- **THEN** the system excludes invoicing, receivables, expense reimbursement, payroll, tax calculation, procurement, subcontractor cost, and ERP workflow from the scope

### Requirement: Project effort budget

The system SHALL allow administrators to store an optional project-wide effort budget as a non-negative number of hours in 0.25-hour increments, independently of contract revenue and labor-cost budget.

#### Scenario: Administrator sets an effort budget

- **WHEN** an administrator creates or updates a project with a valid effort budget
- **THEN** the system stores the effort budget without changing the project's financial baselines

#### Scenario: Administrator leaves effort budget empty

- **WHEN** an administrator creates or updates a project without an effort budget
- **THEN** the system keeps the project usable for plans and actuals without treating the missing value as zero

#### Scenario: Invalid effort budget is rejected

- **WHEN** an administrator submits a negative, non-numeric, or non-quarter-hour effort budget
- **THEN** the system rejects the project submission and shows a validation error

#### Scenario: Internal project omits effort budget

- **WHEN** an internal or non-billable project is saved without an effort budget
- **THEN** the system accepts the project without a budget-completeness warning

### Requirement: Active assignment integrity

The system SHALL keep at most one active assignment for each member and project, accept new active assignments only for active members and active projects, and preserve removed assignments as history.

#### Scenario: Duplicate active assignment is requested

- **WHEN** an interactive, concurrent, direct, or imported write attempts to create an assignment for a member/project pair that already has an active assignment
- **THEN** the system keeps exactly one active assignment and does not create a duplicate active row

#### Scenario: Assignment targets are inactive

- **WHEN** an assignment write targets an inactive member or archived project
- **THEN** the system rejects the write without creating an active assignment

#### Scenario: Removed assignment is assigned again

- **WHEN** an administrator or member creates a valid assignment for a member/project pair whose previous assignments are removed
- **THEN** the system creates or reactivates one active assignment while retaining the removed assignment history

#### Scenario: Administrator changes active assignment role

- **WHEN** an administrator changes the optional role for an existing active member/project assignment
- **THEN** the system updates that active assignment instead of creating another active assignment

#### Scenario: Existing duplicate data is upgraded

- **WHEN** an installation contains multiple active assignments for one member/project pair before the integrity migration
- **THEN** the upgrade deterministically retains one active assignment, marks the others as removed history, and completes the uniqueness enforcement without deleting assignment rows

### Requirement: Project maintenance impact guidance

The system SHALL explain before archiving a project that new effort entry becomes unavailable while historical effort is retained and remains reportable. Before saving project edits, it SHALL explain that current project code, name, and type are reflected in historical effort reports rather than preserving historical classifications.

#### Scenario: Administrator considers archiving

- **WHEN** an administrator views the archive control on a project edit page
- **THEN** the page explains the new-entry restriction and preservation of historical effort before submission

#### Scenario: Administrator changes project classification

- **WHEN** an administrator edits a project code, name, or type
- **THEN** the page explains before saving that historical effort-report labels and classification use current master values
- **AND** the change does not rewrite recorded hours or saved cost snapshots

### Requirement: Consistent project master terminology

The system SHALL use 請求対象, 社内作業, and 非請求 as project-type labels for billable, internal, and non_billable on project list, creation, and editing screens, while preserving stored codes. Assignment management SHALL describe the optional assignment role as 案件内の役割 rather than operation permission.

#### Scenario: Project type display and persistence

- **WHEN** an administrator selects 社内作業 on a project form and saves
- **THEN** the system retains the internal project-type code and displays 社内作業 on the project list and edit page

#### Scenario: Assignment role remains independent

- **WHEN** an administrator edits 案件内の役割 for an assignment
- **THEN** the system retains its existing free-text behavior without changing the member's operation permission

### Requirement: Closing guidance before archiving

The system SHALL explain, next to the archive control of an active project, that remaining effort should be entered and the last month's effort confirmed first, and SHALL show the project's months that have actual effort but unconfirmed effort closing. The guidance SHALL NOT block archiving.

#### Scenario: Project has unconfirmed months

- **WHEN** an administrator opens an active project whose actual effort includes a month that is not confirmed
- **THEN** the system shows the latest such months with links to their closing screens and still allows archiving

#### Scenario: Every month is confirmed

- **WHEN** all months with actual effort for the project are confirmed
- **THEN** the system lists no unconfirmed month

### Requirement: Client name suggestions

The system SHALL offer the distinct client names of all projects, including archived projects, as suggestions when an administrator creates or edits a project, while still accepting a name that is not suggested or an empty value.

#### Scenario: Administrator chooses an existing client

- **WHEN** an administrator opens the project creation or edit form and projects have client names
- **THEN** the client name field offers each distinct name once

#### Scenario: Client has only archived projects

- **WHEN** every project of a client is archived
- **THEN** the client name field still suggests that client

#### Scenario: Administrator enters a new client

- **WHEN** an administrator enters a client name that is not suggested and saves
- **THEN** the system stores that name and suggests it afterwards

### Requirement: Client name whitespace

The system SHALL remove leading and trailing whitespace from client names saved through project forms or CSV import, and SHALL store a name containing only whitespace as unset.

#### Scenario: Imported client has surrounding spaces

- **WHEN** an administrator imports a project CSV whose client name has leading or trailing spaces
- **THEN** the system stores the name without them
