## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Total working hours only save

**Reason**: The daily entry screen no longer has a separate total-hours control. The unified daily entry form saves total working hours together with the rows, including when there are no allocation rows.

**Migration**: Use the unified daily entry form for one day, or the monthly entry screen to record total working hours for several days.

### Requirement: Copy previous day effort

**Reason**: The daily entry screen replaced the immediate previous-day copy with an unsaved draft from the most recent usable workday, which the member reviews before saving.

**Migration**: Use the recent-workday draft described in "Daily entry starting points".
