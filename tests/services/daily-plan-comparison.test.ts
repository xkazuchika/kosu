// @vitest-environment node

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { createDatabaseConnection, runMigrations } from "../../app/db/client";
import { upsertDailyAllocationPlan } from "../../app/db/repositories/daily-allocation-plans";
import {
  createDailyWorkLog,
  deleteDailyWorkLog,
} from "../../app/db/repositories/daily-work-logs";
import {
  createEffortAllocation,
  deleteEffortAllocation,
} from "../../app/db/repositories/effort-allocations";
import { createMember } from "../../app/db/repositories/members";
import { createProject } from "../../app/db/repositories/projects";
import {
  compareDailyPlans,
  getDailyPlanComparison,
  type DailyPlanComparisonInput,
} from "../../app/services/daily-plan-comparison";

const past = "2026-12-10";
const today = "2026-12-15";
const future = "2026-12-20";

function compare(input: Partial<DailyPlanComparisonInput>) {
  const result = compareDailyPlans({
    month: "2026-12",
    today,
    plans: [],
    actuals: [],
    workLogs: [],
    ...input,
  });
  return {
    ...result,
    on: (date: string) => result.rows.find((row) => row.date === date)!,
  };
}

const plan = (planDate: string, plannedHours: number, projectId = "A") => ({
  planDate,
  plannedHours,
  projectId,
});
const actual = (workDate: string, allocatedHours: number, projectId = "A") => ({
  workDate,
  allocatedHours,
  projectId,
});
const log = (workDate: string, totalWorkingHours: number) => ({
  workDate,
  totalWorkingHours,
});

test("a past date compares planned and actual hours", () => {
  const result = compare({
    plans: [plan(past, 8)],
    actuals: [actual(past, 6)],
    workLogs: [log(past, 6)],
  });

  expect(result.rows).toHaveLength(31);
  expect(result.on(past)).toMatchObject({
    plannedHours: 8,
    actualHours: 6,
    variance: -2,
    isCompared: true,
    isUpcoming: false,
    isMissingActual: false,
    isUnplanned: false,
    unallocatedHours: 0,
  });
  expect(result.summary).toMatchObject({
    plannedHours: 8,
    actualHours: 6,
    variance: -2,
    upcomingPlannedHours: 0,
  });
});

test("work moved between projects stays visible when the day's total matches", () => {
  const result = compare({
    plans: [plan(past, 8, "A")],
    actuals: [actual(past, 4, "A"), actual(past, 4, "B")],
    workLogs: [log(past, 8)],
  });

  expect(result.on(past).variance).toBe(0);
  expect(result.on(past).projects).toEqual([
    { projectId: "A", plannedHours: 8, actualHours: 4, variance: -4 },
    { projectId: "B", plannedHours: 0, actualHours: 4, variance: 4 },
  ]);
});

test("several allocations to one project are combined", () => {
  const result = compare({
    plans: [plan(past, 5)],
    actuals: [actual(past, 2), actual(past, 3)],
    workLogs: [log(past, 5)],
  });

  expect(result.on(past).projects).toEqual([
    { projectId: "A", plannedHours: 5, actualHours: 5, variance: 0 },
  ]);
});

test("future plans are upcoming and never counted as a shortfall", () => {
  const result = compare({ plans: [plan(future, 8)] });

  expect(result.on(future)).toMatchObject({
    isCompared: false,
    isUpcoming: true,
    isMissingActual: false,
  });
  expect(result.summary).toEqual({
    plannedHours: 0,
    actualHours: 0,
    variance: 0,
    upcomingPlannedHours: 8,
    missingActualDays: 0,
    unplannedDays: 0,
  });
});

test("today is upcoming until effort is allocated", () => {
  const before = compare({
    plans: [plan(today, 8)],
    workLogs: [log(today, 8)],
  });
  expect(before.on(today)).toMatchObject({
    isCompared: false,
    isUpcoming: true,
    unallocatedHours: 8,
  });
  expect(before.summary.upcomingPlannedHours).toBe(8);

  const after = compare({
    plans: [plan(today, 8)],
    actuals: [actual(today, 7)],
    workLogs: [log(today, 7)],
  });
  expect(after.on(today)).toMatchObject({ isCompared: true, variance: -1 });
  expect(after.summary).toMatchObject({
    plannedHours: 8,
    variance: -1,
    upcomingPlannedHours: 0,
  });
});

test("a planned past date without a work log is reported as missing", () => {
  const result = compare({
    plans: [plan(past, 8), plan("2026-12-11", 8)],
    workLogs: [log("2026-12-11", 0)],
  });

  expect(result.on(past)).toMatchObject({
    isMissingActual: true,
    variance: -8,
  });
  // 0時間と入力した日は、未入力ではない。
  expect(result.on("2026-12-11")).toMatchObject({
    isMissingActual: false,
    variance: -8,
  });
  expect(result.summary.missingActualDays).toBe(1);
});

test("differences from the total working hours are reported in both directions", () => {
  const result = compare({
    plans: [plan(past, 8), plan("2026-12-11", 8)],
    actuals: [actual(past, 7.5), actual("2026-12-11", 8)],
    workLogs: [log(past, 8), log("2026-12-11", 7)],
  });

  expect(result.on(past)).toMatchObject({
    actualHours: 7.5,
    unallocatedHours: 0.5,
  });
  expect(result.on("2026-12-11").unallocatedHours).toBe(-1);
});

test("unplanned work is flagged and kept in the variance total", () => {
  const result = compare({
    plans: [plan("2026-12-11", 8)],
    actuals: [actual(past, 4), actual("2026-12-11", 8)],
    workLogs: [log(past, 4), log("2026-12-11", 8)],
  });

  expect(result.on(past)).toMatchObject({ isUnplanned: true, variance: 4 });
  expect(result.summary).toMatchObject({ variance: 4, unplannedDays: 1 });
});

test("compared and upcoming plans add up to the monthly total", () => {
  const plans = [plan(past, 8), plan(today, 6.25), plan(future, 7.75)];
  const { summary } = compare({
    plans,
    actuals: [actual(future, 1)],
    workLogs: [log(future, 1)],
  });

  expect(summary.plannedHours).toBe(15.75);
  expect(summary.upcomingPlannedHours).toBe(6.25);
  expect(summary.plannedHours + summary.upcomingPlannedHours).toBe(22);
});

test("a month without daily plans is identified", () => {
  expect(compare({ actuals: [actual(past, 8)] }).hasDailyPlans).toBe(false);
  expect(compare({ plans: [plan(past, 8)] }).hasDailyPlans).toBe(true);
});

test("stored data excludes deleted effort, other members, and cost rates", () => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "kosu-daily-comparison-"));
  const connection = createDatabaseConnection(
    path.join(dataDir, "test.sqlite"),
  );

  try {
    runMigrations(connection);
    const { db } = connection;
    const [member, other] = ["a", "b"].map((name) =>
      createMember(db, {
        displayName: name,
        email: `${name}@example.com`,
        passwordHash: "x",
        hourlyCostRate: 98765,
      }),
    );
    const [second, first] = ["P-2", "P-1"].map((code) =>
      createProject(db, { code, name: `案件${code}`, projectType: "billable" }),
    );
    const record = (memberId: string, workDate: string, projectId: string) => {
      const workLog = createDailyWorkLog(db, {
        memberId,
        workDate,
        totalWorkingHours: 4,
      });
      const allocation = createEffortAllocation(db, {
        dailyWorkLogId: workLog.id,
        memberId,
        projectId,
        allocatedHours: 4,
        hourlyCostRateSnapshot: 98765,
      });
      return { workLog, allocation };
    };

    for (const project of [second, first]) {
      upsertDailyAllocationPlan(db, {
        memberId: member.id,
        projectId: project.id,
        planDate: past,
        plannedHours: 4,
      });
    }
    record(member.id, past, first.id);
    record(other.id, past, first.id);
    deleteDailyWorkLog(
      db,
      record(member.id, "2026-12-11", first.id).workLog.id,
      "2026-12-12T00:00:00.000Z",
    );
    deleteEffortAllocation(
      db,
      record(member.id, "2026-12-12", first.id).allocation.id,
      "2026-12-12T00:00:00.000Z",
    );

    const result = getDailyPlanComparison(db, {
      memberId: member.id,
      month: "2026-12",
      today,
    });

    expect(result.summary).toMatchObject({
      plannedHours: 8,
      actualHours: 4,
      variance: -4,
    });
    expect(
      result.rows
        .find((row) => row.date === past)!
        .projects.map((project) => project.projectName),
    ).toEqual(["案件P-1", "案件P-2"]);
    expect(JSON.stringify(result)).not.toMatch(/98765|cost/i);
  } finally {
    connection.sqlite.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
