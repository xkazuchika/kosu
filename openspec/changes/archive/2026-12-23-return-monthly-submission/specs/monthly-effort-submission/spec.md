## ADDED Requirements

### Requirement: Administrator returns a submission with a reason

The system SHALL allow an administrator to return a submitted member/month to draft with a required reason while the month's effort is open, without changing saved effort.

#### Scenario: Administrator returns a submitted month

- **WHEN** an administrator returns a submitted member/month in an open month with a non-blank reason
- **THEN** the system sets it to draft, records the administrator, time, and reason, and keeps the work logs and allocations unchanged

#### Scenario: Reason is blank

- **WHEN** an administrator attempts to return a submission without a reason
- **THEN** the system rejects the request and leaves the submission submitted

#### Scenario: Month is protected

- **WHEN** an administrator attempts to return a submission while the month's effort is in review or confirmed
- **THEN** the system rejects the request according to monthly-close protection

#### Scenario: Submission is still draft

- **WHEN** an administrator attempts to return a member/month that is not submitted
- **THEN** the system rejects the request and changes no recorded reason

#### Scenario: Non-administrator attempts a return

- **WHEN** a non-administrator attempts to return any submission, including their own
- **THEN** the system denies the request without changing the submission

#### Scenario: Returned month is viewed

- **WHEN** the target member or an administrator views a member/month whose latest return to draft was made by an administrator
- **THEN** the system shows who returned it, when, and the reason, distinctly from a return caused by an effort change

## MODIFIED Requirements

### Requirement: Submission invalidation metadata

The system SHALL return a submitted member/month to draft after a successful actual-effort write and record the actor and invalidation timestamp. Only the latest return to draft is kept, whether caused by an effort change or by an administrator.

#### Scenario: Submitted effort is changed

- **WHEN** an authorized actual-effort write succeeds for a submitted member/month
- **THEN** the system atomically returns that submission to draft, records who invalidated it and when, and clears any earlier return reason

#### Scenario: Returned effort is corrected

- **WHEN** an actual-effort write succeeds for a member/month that an administrator has returned and that is still draft
- **THEN** the system keeps the recorded administrator, time, and reason

#### Scenario: Failed write does not invalidate submission

- **WHEN** an actual-effort write fails validation or is rejected before changing data
- **THEN** the existing submission state remains unchanged
