import {
  startMonthlyEffortReview,
  confirmMonthlyEffortClose,
} from "../../app/services/monthly-effort-close";
// @vitest-environment node

import { afterEach, beforeEach, describe, expect, test } from "vitest";

import type { DatabaseConnection, KosuDatabase } from "../../app/db/client";
import { createDailyAllocationPlan } from "../support/monthly-cost-close-fixtures";
import { createDailyWorkLog } from "../../app/db/repositories/daily-work-logs";
import {
  createEffortAllocation,
  updateEffortAllocation,
} from "../../app/db/repositories/effort-allocations";
import { createMember, updateMember } from "../../app/db/repositories/members";
import {
  appendMonthlyCostCloseEvent,
  getOrCreateMonthlyCostClose,
  listMonthlyCostCloseEvents,
  listMonthlyCostCloseProjectSnapshots,
  updateMonthlyCostClose,
} from "../../app/db/repositories/monthly-cost-closes";
import { createMonthlyPlan } from "../../app/db/repositories/monthly-plans";
import {
  findMonthlyEffortSubmission,
  invalidateSubmittedMonthlyEffort,
} from "../../app/db/repositories/monthly-effort-submissions";
import {
  archiveProject,
  createProject,
  updateProject,
} from "../../app/db/repositories/projects";
import { approveMonthlyCostClose } from "../../app/services/monthly-cost-approval";
import { getMonthlyCostCompleteness } from "../../app/services/monthly-cost-completeness";
import { submitMonthlyEffort } from "../../app/services/monthly-effort-submission";
import {
  correctMissingHourlyCostSnapshot,
  getMonthlyCostCloseState,
  reopenMonthlyCostClose,
  requireOpenMonth,
  startMonthlyCostReview,
} from "../../app/services/monthly-cost-close";
import { listUnconfirmedProjectMonths } from "../../app/services/project-effort";
import { listProjectFinancialReview } from "../../app/services/project-financials";
import { createTestDatabase } from "../db/helpers";

let connection: DatabaseConnection;
let db: KosuDatabase;

beforeEach(() => {
  connection = createTestDatabase();
  db = connection.db;
});

afterEach(() => {
  connection.sqlite.close();
});

function createActors() {
  const admin = createMember(db, {
    displayName: "Admin",
    email: "admin@example.com",
    passwordHash: "hash",
    role: "admin",
    hourlyCostRate: 2_000,
  });
  const member = createMember(db, {
    displayName: "Taro",
    email: "taro@example.com",
    passwordHash: "hash",
    hourlyCostRate: 1_000,
  });
  return { admin, member };
}

function createBillableProject() {
  return createProject(db, {
    code: "PRJ-001",
    name: "Website",
    projectType: "billable",
    contractRevenueAmount: 100_000,
    laborCostBudgetAmount: 60_000,
  });
}

function createBalancedActual(
  memberId: string,
  projectId: string,
  workDate = "2026-07-15",
  rate: number | null = 1_000,
) {
  const workLog = createDailyWorkLog(db, {
    memberId,
    workDate,
    totalWorkingHours: 8,
  });
  const allocation = createEffortAllocation(db, {
    dailyWorkLogId: workLog.id,
    memberId,
    projectId,
    allocatedHours: 8,
    hourlyCostRateSnapshot: rate,
  });
  return { allocation, workLog };
}

describe("monthly cost close lifecycle", () => {
  test("treats a missing row as open and appends audited lifecycle events", () => {
    const { admin } = createActors();

    expect(getMonthlyCostCloseState(db, "2026-07")).toMatchObject({
      status: "open",
      isProtected: false,
    });
    startMonthlyEffortReview(db, { month: "2026-07", actorMemberId: admin.id });
    confirmMonthlyEffortClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
    });
    startMonthlyCostReview(db, {
      month: "2026-07",
      actorMemberId: admin.id,
      occurredAt: "2026-08-01T01:00:00.000Z",
    });
    expect(getMonthlyCostCloseState(db, "2026-07")).toMatchObject({
      status: "in_review",
      isProtected: true,
    });

    let protectedResponse: unknown;
    try {
      requireOpenMonth(db, "2026-07");
    } catch (error) {
      protectedResponse = error;
    }
    expect(protectedResponse).toBeInstanceOf(Response);
    expect((protectedResponse as Response).status).toBe(423);

    expect(() =>
      reopenMonthlyCostClose(db, {
        month: "2026-07",
        actorMemberId: admin.id,
        reason: " ",
      }),
    ).toThrow("再オープン理由");
    reopenMonthlyCostClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
      reason: "入力漏れを修正するため",
      occurredAt: "2026-08-01T02:00:00.000Z",
    });

    const close = getMonthlyCostCloseState(db, "2026-07").close!;
    expect(close.status).toBe("open");
    expect(
      listMonthlyCostCloseEvents(db, close.id).filter(
        (event) => !event.eventType.startsWith("effort_"),
      ),
    ).toMatchObject([
      {
        eventType: "entered_review",
        previousStatus: "open",
        nextStatus: "in_review",
      },
      {
        eventType: "reopened",
        previousStatus: "in_review",
        nextStatus: "open",
        reason: "入力漏れを修正するため",
      },
    ]);
  });

  test("reports stable blockers and a non-blocking daily/monthly plan warning", () => {
    const { member } = createActors();
    const project = createProject(db, {
      code: "PRJ-001",
      name: "Website",
      projectType: "billable",
    });
    createMonthlyPlan(db, {
      memberId: member.id,
      projectId: project.id,
      month: "2026-07",
      plannedHours: 10,
      hourlyCostRateSnapshot: null,
    });
    createDailyAllocationPlan(db, {
      memberId: member.id,
      projectId: project.id,
      planDate: "2026-07-01",
      plannedHours: 4,
    });
    const workLog = createDailyWorkLog(db, {
      memberId: member.id,
      workDate: "2026-07-02",
      totalWorkingHours: 8,
    });
    createEffortAllocation(db, {
      dailyWorkLogId: workLog.id,
      memberId: member.id,
      projectId: project.id,
      allocatedHours: 4,
      hourlyCostRateSnapshot: null,
    });

    const result = getMonthlyCostCompleteness(db, "2026-07");
    expect(result.blockers.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "UNBALANCED_WORK_LOG",
        "MISSING_MONTHLY_PLAN_COST",
        "MISSING_MONTHLY_ALLOCATION_COST",
        "MISSING_BILLABLE_CONTRACT_REVENUE",
        "MISSING_BILLABLE_LABOR_BUDGET",
      ]),
    );
    expect(result.warnings.map((issue) => issue.code)).toContain(
      "DAILY_MONTHLY_PLAN_MISMATCH",
    );
  });

  test("requires explicit submission even when required-member activity is zero", () => {
    const { member } = createActors();
    const project = createProject(db, {
      code: "PRJ-001",
      name: "Zero activity",
      projectType: "billable",
    });
    createMonthlyPlan(db, {
      memberId: member.id,
      projectId: project.id,
      month: "2026-07",
      plannedHours: 0,
      hourlyCostRateSnapshot: null,
    });

    expect(getMonthlyCostCompleteness(db, "2026-07").blockers).toEqual([
      expect.objectContaining({
        code: "MISSING_EFFORT_SUBMISSION",
        memberId: member.id,
        href: `/work-logs/month?month=2026-07&memberId=${member.id}`,
      }),
    ]);

    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });
    expect(getMonthlyCostCompleteness(db, "2026-07")).toEqual({
      blockers: [],
      warnings: [],
    });
  });

  test("keeps the month open until all required submissions exist", () => {
    const { admin, member } = createActors();
    createMonthlyPlan(db, {
      memberId: member.id,
      projectId: createBillableProject().id,
      month: "2026-07",
      plannedHours: 0,
      hourlyCostRateSnapshot: null,
    });

    expect(() =>
      startMonthlyCostReview(db, {
        month: "2026-07",
        actorMemberId: admin.id,
      }),
    ).toThrow("月次工数が未提出");
    expect(getMonthlyCostCloseState(db, "2026-07").status).toBe("open");

    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });
    startMonthlyEffortReview(db, { month: "2026-07", actorMemberId: admin.id });
    confirmMonthlyEffortClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
    });
    startMonthlyCostReview(db, {
      month: "2026-07",
      actorMemberId: admin.id,
    });
    expect(getMonthlyCostCloseState(db, "2026-07").status).toBe("in_review");
  });

  test("reports missing historical cost snapshots needed by month-end cumulative values", () => {
    const { member } = createActors();
    const project = createBillableProject();
    createBalancedActual(member.id, project.id, "2026-06-30", null);

    expect(getMonthlyCostCompleteness(db, "2026-07").blockers).toEqual([
      expect.objectContaining({
        code: "MISSING_HISTORICAL_ALLOCATION_COST",
        workDate: "2026-06-30",
      }),
    ]);
  });

  test("warns about earlier unapproved months without going back before the first approval", () => {
    const { admin, member } = createActors();
    const project = createBillableProject();
    for (const workDate of ["2026-05-01", "2026-06-01", "2026-07-01"])
      createBalancedActual(member.id, project.id, workDate, 1000);
    const warnings = (month: string) =>
      getMonthlyCostCompleteness(db, month).warnings.filter(
        (issue) => issue.code === "EARLIER_MONTHS_NOT_APPROVED",
      );
    const setStatus = (month: string, status: "open" | "approved") => {
      const close = getOrCreateMonthlyCostClose(db, month);
      if (status === "approved")
        appendMonthlyCostCloseEvent(db, {
          closeId: close.id,
          eventType: "approved",
          actorMemberId: admin.id,
          occurredAt: "2026-08-01T00:00:00.000Z",
        });
      updateMonthlyCostClose(db, close.id, {
        status,
        updatedAt: "2026-08-01T00:00:00.000Z",
      });
    };

    expect(warnings("2026-05")).toEqual([]);
    expect(warnings("2026-07")).toEqual([
      expect.objectContaining({
        severity: "warning",
        detail: expect.stringContaining("2026-05、2026-06。"),
        href: "/period-locks?month=2026-05",
      }),
    ]);

    // 2026-06 から承認を始めたなら、それより前は求めない。
    setStatus("2026-06", "approved");
    expect(warnings("2026-07")).toEqual([]);

    // 再オープンして未承認に戻った月は、改めて知らせる。
    setStatus("2026-06", "open");
    expect(warnings("2026-07")).toEqual([
      expect.objectContaining({
        detail: expect.stringMatching(/^2026-06。/),
        href: "/period-locks?month=2026-06",
      }),
    ]);
  });

  test("lists a project's months whose effort is not confirmed, newest first", () => {
    const { member } = createActors();
    const project = createBillableProject();
    for (const workDate of ["2026-05-01", "2026-06-01", "2026-07-01"])
      createBalancedActual(member.id, project.id, workDate);
    const setEffort = (
      month: string,
      effortStatus: "in_review" | "confirmed",
    ) =>
      updateMonthlyCostClose(db, getOrCreateMonthlyCostClose(db, month).id, {
        effortStatus,
        updatedAt: "2026-08-01T00:00:00.000Z",
      });
    setEffort("2026-05", "confirmed");
    setEffort("2026-06", "in_review");

    expect(listUnconfirmedProjectMonths(db, project.id)).toEqual([
      "2026-07",
      "2026-06",
    ]);
    expect(listUnconfirmedProjectMonths(db, "unknown")).toEqual([]);
  });

  test("corrects only missing snapshots with an explicit rate and reason and records the event", () => {
    const { admin, member } = createActors();
    const project = createBillableProject();
    const plan = createMonthlyPlan(db, {
      memberId: member.id,
      projectId: project.id,
      month: "2026-07",
      plannedHours: 8,
      hourlyCostRateSnapshot: null,
    });

    expect(() =>
      correctMissingHourlyCostSnapshot(db, {
        month: "2026-07",
        actorMemberId: admin.id,
        targetType: "monthly_plan",
        targetId: plan.id,
        hourlyCostRate: 1_200,
        reason: "",
      }),
    ).toThrow("補正の理由");

    correctMissingHourlyCostSnapshot(db, {
      month: "2026-07",
      actorMemberId: admin.id,
      targetType: "monthly_plan",
      targetId: plan.id,
      hourlyCostRate: 1_200,
      reason: "雇用契約の単価を確認",
      occurredAt: "2026-08-01T00:00:00.000Z",
    });

    expect(
      listProjectFinancialReview(db, { month: "2026-07" })[0].monthlyPlanned
        .knownCost,
    ).toBe(9_600);
    const close = getMonthlyCostCloseState(db, "2026-07").close!;
    expect(listMonthlyCostCloseEvents(db, close.id)).toMatchObject([
      {
        eventType: "cost_snapshot_corrected",
        reason: "雇用契約の単価を確認",
        targetType: "monthly_plan",
        targetId: plan.id,
        nextHourlyCostRate: 1_200,
      },
    ]);
  });
});

describe("monthly cost approval", () => {
  test("rolls back snapshots and event when the final status update fails", () => {
    const { admin, member } = createActors();
    const project = createBillableProject();
    createBalancedActual(member.id, project.id);
    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });
    startMonthlyEffortReview(db, { month: "2026-07", actorMemberId: admin.id });
    confirmMonthlyEffortClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
    });
    startMonthlyCostReview(db, { month: "2026-07", actorMemberId: admin.id });
    const close = getMonthlyCostCloseState(db, "2026-07").close!;
    connection.sqlite.exec(`
      create trigger reject_monthly_cost_approval
      before update of status on monthly_cost_closes
      when new.status = 'approved'
      begin
        select raise(abort, 'approval rejected');
      end
    `);

    expect(() =>
      approveMonthlyCostClose(db, {
        month: "2026-07",
        actorMemberId: admin.id,
      }),
    ).toThrow("approval rejected");

    expect(getMonthlyCostCloseState(db, "2026-07").status).toBe("in_review");
    expect(listMonthlyCostCloseProjectSnapshots(db, close.id)).toEqual([]);
    expect(
      listMonthlyCostCloseEvents(db, close.id).map((event) => event.eventType),
    ).toEqual(["effort_reviewed", "effort_confirmed", "entered_review"]);
  });

  test("keeps approved financial views immutable after master edits and future actuals", () => {
    const { admin, member } = createActors();
    const project = createBillableProject();
    createMonthlyPlan(db, {
      memberId: member.id,
      projectId: project.id,
      month: "2026-07",
      plannedHours: 10,
      hourlyCostRateSnapshot: 1_000,
    });
    createBalancedActual(member.id, project.id);
    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });
    startMonthlyEffortReview(db, { month: "2026-07", actorMemberId: admin.id });
    confirmMonthlyEffortClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
    });
    startMonthlyCostReview(db, { month: "2026-07", actorMemberId: admin.id });
    approveMonthlyCostClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
      occurredAt: "2026-08-01T00:00:00.000Z",
    });

    const approved = listProjectFinancialReview(db, { month: "2026-07" })[0];
    expect(approved).toMatchObject({
      source: "approved_snapshot",
      project: { name: "Website", isArchived: false },
      contractRevenueAmount: 100_000,
      laborCostBudgetAmount: 60_000,
      monthlyPlanned: { knownCost: 10_000 },
      monthlyActual: { knownCost: 8_000 },
      cumulativeActual: { knownCost: 8_000 },
    });

    updateProject(db, project.id, {
      name: "Renamed",
      contractRevenueAmount: 999_999,
      laborCostBudgetAmount: 1,
    });
    archiveProject(db, project.id, "2026-08-02T00:00:00.000Z");
    updateMember(db, member.id, { hourlyCostRate: 9_999 });
    const future = createBalancedActual(
      member.id,
      project.id,
      "2026-08-15",
      9_999,
    );
    updateEffortAllocation(db, future.allocation.id, { allocatedHours: 12 });

    expect(listProjectFinancialReview(db, { month: "2026-07" })[0]).toEqual(
      approved,
    );
  });

  test("approval rechecks submissions and reopen or financial-only correction preserves them", () => {
    const { admin, member } = createActors();
    const project = createBillableProject();
    const plan = createMonthlyPlan(db, {
      memberId: member.id,
      projectId: project.id,
      month: "2026-07",
      plannedHours: 0,
      hourlyCostRateSnapshot: null,
    });
    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });
    startMonthlyEffortReview(db, { month: "2026-07", actorMemberId: admin.id });
    confirmMonthlyEffortClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
    });
    startMonthlyCostReview(db, { month: "2026-07", actorMemberId: admin.id });
    invalidateSubmittedMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: admin.id,
      invalidatedAt: "2026-08-01T00:00:00.000Z",
    });

    expect(() =>
      approveMonthlyCostClose(db, {
        month: "2026-07",
        actorMemberId: admin.id,
      }),
    ).toThrow("未解決のブロッカー");
    expect(getMonthlyCostCloseState(db, "2026-07").status).toBe("in_review");

    reopenMonthlyCostClose(db, {
      month: "2026-07",
      actorMemberId: admin.id,
      reason: "提出をやり直すため",
    });
    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });
    correctMissingHourlyCostSnapshot(db, {
      month: "2026-07",
      actorMemberId: admin.id,
      targetType: "monthly_plan",
      targetId: plan.id,
      hourlyCostRate: 1_000,
      reason: "原価だけ補正",
    });
    expect(findMonthlyEffortSubmission(db, member.id, "2026-07")?.status).toBe(
      "submitted",
    );
  });
});
