## Purpose

Provide role-aware dashboard summaries for monthly effort, planning, and operational status.

## Requirements

### Requirement: Member dashboard

The system SHALL provide a role-appropriate dashboard after login for non-administrator members.

#### Scenario: Member opens dashboard

- **WHEN** a non-administrator signs in
- **THEN** the system displays today's input status, current-month planned hours, current-month actual hours, allocation warnings, and assigned projects

#### Scenario: Member has incomplete daily allocation

- **WHEN** a member has a daily work log whose allocations do not match total working hours
- **THEN** the dashboard displays an incomplete allocation warning for that member

### Requirement: Administrator dashboard

The system SHALL provide an administrator dashboard with lightweight operational summaries.

#### Scenario: Administrator opens dashboard

- **WHEN** an administrator signs in
- **THEN** the system displays team input status, incomplete allocations, self-assigned project alerts, overplanned members, project effort summaries, and locked-period status

#### Scenario: Administrator reviews self-assignment alert

- **WHEN** a member has self-assigned to a project
- **THEN** the administrator dashboard displays the member, project, and assignment date for review

### Requirement: Dashboard empty states

The system SHALL display useful empty states on dashboards when setup or work data is missing.

#### Scenario: No projects exist

- **WHEN** an administrator opens the dashboard before any projects exist
- **THEN** the system displays guidance to create or import projects

#### Scenario: Member has no assigned projects

- **WHEN** a member opens the dashboard without active project assignments
- **THEN** the system displays a clear no-assigned-projects state

### Requirement: Dashboard navigation

The system SHALL link dashboard summaries to the related operational pages.

#### Scenario: Administrator follows incomplete allocation summary

- **WHEN** an administrator selects the incomplete allocation summary
- **THEN** the system opens the related allocation completeness report or filtered work-log view

#### Scenario: Member follows input status

- **WHEN** a member selects today's input status
- **THEN** the system opens that member's daily work-log entry page for today

#### Scenario: Member follows current-month allocation warning

- **WHEN** a member selects the current-month incomplete allocation summary or warning
- **THEN** the system opens that member's work-log list filtered to the current month and unbalanced entries

### Requirement: Dashboard next-action guidance

The system SHALL present the dashboard as a role-aware starting point that highlights what the user should do next.

#### Scenario: Member sees today's next action

- **WHEN** a non-administrator opens the dashboard
- **THEN** the system highlights today's actual effort status and provides a clear action to enter or review today's actual effort

#### Scenario: Dashboard prioritizes today first

- **WHEN** any authenticated user opens the dashboard
- **THEN** the system places today's relevant work or team status ahead of lower-priority monthly summaries

#### Scenario: Member sees monthly workflow status

- **WHEN** a non-administrator opens the dashboard
- **THEN** the system summarizes current-month planned effort, actual effort, allocation issues, and lock state in a way that guides the user to the relevant workflow when attention is needed

#### Scenario: Administrator sees team next actions

- **WHEN** an administrator opens the dashboard
- **THEN** the system highlights team input status, incomplete actual effort, overplanned members, project status, and lock state as operational next actions

### Requirement: Monthly submission dashboard status

The system SHALL present role-appropriate monthly effort submission status and next actions on the dashboard.

#### Scenario: Member sees own submission status

- **WHEN** a non-administrator opens the dashboard
- **THEN** the system shows whether the current month is draft or submitted and links draft state to the monthly effort review and submission workflow

#### Scenario: Administrator sees team submission summary

- **WHEN** an administrator opens the dashboard
- **THEN** the system shows submitted and required member counts for the current month and identifies required members who remain draft

#### Scenario: Administrator follows incomplete submission

- **WHEN** an administrator selects a draft member from the submission summary
- **THEN** the system opens that member's monthly work-log review context so the administrator can inspect balance and submit when authorized

#### Scenario: Zero-hour submission is complete

- **WHEN** a required member has submitted a month with no saved effort
- **THEN** the dashboard counts the member as submitted rather than missing input

### Requirement: Dashboard navigation is contextual

The system SHALL link dashboard items to relevant workflows only when the link is contextual to the displayed status.

#### Scenario: Dashboard card links to related work

- **WHEN** a dashboard card describes a specific actionable state such as today's input, incomplete actuals, overplanned members, or assigned projects
- **THEN** the system may link that card or action to the related workflow

#### Scenario: Dashboard avoids duplicating the full sidebar

- **WHEN** the dashboard is displayed
- **THEN** the system does not repeat all major workflow navigation links that are already available in the application navigation

### Requirement: Dashboard visual hierarchy

The system SHALL make dashboard sections scannable by workflow and urgency.

#### Scenario: User scans the dashboard

- **WHEN** a user opens the dashboard
- **THEN** the system groups cards and summaries into readable sections with clear headings, concise descriptions, and restrained visual emphasis

#### Scenario: Empty or incomplete setup is shown

- **WHEN** dashboard data is missing because setup or assignments are incomplete
- **THEN** the system shows a useful empty state or next action instead of a blank metric-only card

#### Scenario: Dashboard shows workflow orientation

- **WHEN** the dashboard is displayed
- **THEN** the system helps users understand the current month workflow from setup to planning, actual entry, and review without duplicating all sidebar links

### Requirement: Previous month closing reminder

The system SHALL keep the previous calendar month visible on the dashboard until its effort is confirmed, when that month has at least one required submitter.

#### Scenario: Member has not submitted the previous month

- **WHEN** a required member whose previous month is still draft and open opens the dashboard
- **THEN** the system states that the previous month is not submitted and links to that month's submission screen

#### Scenario: Administrator sees the team's previous month

- **WHEN** an administrator opens the dashboard while the previous month's effort is not confirmed
- **THEN** the system shows the submitted and required counts, links to members who remain draft, and links to that month's closing screen

#### Scenario: Nothing remains for the previous month

- **WHEN** the previous month's effort is confirmed, or no member was required to submit it
- **THEN** the dashboard shows no previous-month reminder

#### Scenario: Member's own work is complete

- **WHEN** a non-administrator has submitted the previous month but the month is not confirmed
- **THEN** the dashboard shows no previous-month reminder and exposes no other member's status

### Requirement: Members without an entry today

The system SHALL show administrators the active members who have no work log for the workspace's current date, except on Saturdays and Sundays. Members whose start date is after today SHALL be excluded from the list and the member count unless they have a work log for today.

#### Scenario: Active member has not entered today

- **WHEN** an administrator opens the dashboard on a weekday and an active member who has started has no work log for today
- **THEN** the system shows that member's name with a link to that member's daily entry page for today

#### Scenario: Member has not started

- **WHEN** an active member's start date is after today and they have no work log for today
- **THEN** the system neither lists nor counts that member in today's input status

#### Scenario: Today is a weekend

- **WHEN** an administrator opens the dashboard on a Saturday or Sunday
- **THEN** the system lists no member as missing today's entry

#### Scenario: Member opens the dashboard

- **WHEN** a non-administrator opens the dashboard
- **THEN** the system exposes no other member's input status

### Requirement: Returned submission notice

The system SHALL show a member each of their own months that an administrator returned, until the month is submitted again or becomes protected.

#### Scenario: Member has a returned month

- **WHEN** a member with a returned draft month opens the dashboard
- **THEN** the system shows the month, the reason, and a link to that month's submission screen, even if the month is older than the previous month

#### Scenario: Returned month is the previous month

- **WHEN** the returned month is also the previous month
- **THEN** the system shows the returned notice instead of a second notice that the month is not submitted

#### Scenario: Member submits again

- **WHEN** the member submits the returned month again
- **THEN** the dashboard no longer shows the returned notice for that month

#### Scenario: Another member's return

- **WHEN** a non-administrator opens the dashboard while another member has a returned month
- **THEN** the system exposes neither that return nor its reason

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

## Future Scope (v0.3+)

- Administrator-only financial summaries are outside the v0.2 public dashboard scope.
- Full planned-versus-actual dashboard summaries that combine capacity, plans, and actual allocations are outside the v0.2 public dashboard scope.
