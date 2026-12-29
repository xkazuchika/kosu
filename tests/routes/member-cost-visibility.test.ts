// @vitest-environment node

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createDatabaseConnection } from "../../app/db/client";
import { upsertDailyAllocationPlan } from "../../app/db/repositories/daily-allocation-plans";
import { createDailyWorkLog } from "../../app/db/repositories/daily-work-logs";
import { createEffortAllocation } from "../../app/db/repositories/effort-allocations";
import { createMonthlyPlan } from "../../app/db/repositories/monthly-plans";
import { createProjectAssignment } from "../../app/db/repositories/project-assignments";
import { createProject } from "../../app/db/repositories/projects";
import { members } from "../../app/db/schema";
import { loader as appLayoutLoader } from "../../app/routes/app-layout";
import { loader as dailyPlansLoader } from "../../app/routes/daily-plans";
import { loader as dashboardLoader } from "../../app/routes/dashboard";
import { loader as monthlyPlansLoader } from "../../app/routes/monthly-plans";
import { loader as profileLoader } from "../../app/routes/profile";
import { loader as projectsLoader } from "../../app/routes/projects";
import { loader as reportsLoader } from "../../app/routes/reports";
import { loader as dailyComparisonLoader } from "../../app/routes/reports.daily-planned-vs-actual";
import { loader as plannedVsActualLoader } from "../../app/routes/reports.planned-vs-actual";
import { loader as selfAssignLoader } from "../../app/routes/self-assign";
import { loader as workLogsLoader } from "../../app/routes/work-logs";
import { loader as workLogDateLoader } from "../../app/routes/work-logs.$date";
import { loader as workLogMonthLoader } from "../../app/routes/work-logs.month";
import { loader as workLogWeekLoader } from "../../app/routes/work-logs.week";
import {
  buildContext,
  setupAndLogin,
  type RouteLoaderHandler,
} from "./helpers";

const costRate = 987_654;
let dataDir: string;
let cookie: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-07-15T03:00:00.000Z"));
  dataDir = mkdtempSync(path.join(os.tmpdir(), "kosu-member-cost-"));
  cookie = await setupAndLogin(dataDir, "password123", "member");

  const { db, sqlite } = createDatabaseConnection();
  const [member] = db
    .update(members)
    .set({ hourlyCostRate: costRate })
    .returning()
    .all();
  const project = createProject(db, {
    code: "COST-001",
    name: "原価の確認",
    projectType: "internal",
  });
  const target = { memberId: member.id, projectId: project.id };
  createProjectAssignment(db, { ...target, assignmentSource: "admin" });
  createMonthlyPlan(db, {
    ...target,
    month: "2026-07",
    plannedHours: 40,
    hourlyCostRateSnapshot: costRate,
  });
  upsertDailyAllocationPlan(db, {
    ...target,
    planDate: "2026-07-15",
    plannedHours: 6,
  });
  const workLog = createDailyWorkLog(db, {
    memberId: member.id,
    workDate: "2026-07-15",
    totalWorkingHours: 6,
  });
  createEffortAllocation(db, {
    ...target,
    dailyWorkLogId: workLog.id,
    allocatedHours: 6,
    hourlyCostRateSnapshot: costRate,
  });
  sqlite.close();
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.KOSU_DATA_DIR;
  rmSync(dataDir, { recursive: true, force: true });
});

describe("cost rates in data sent to non-administrators", () => {
  test.each([
    ["app layout", appLayoutLoader],
    ["dashboard", dashboardLoader],
    ["profile", profileLoader],
    ["projects", projectsLoader],
    ["self assign", selfAssignLoader],
    ["monthly plans", monthlyPlansLoader],
    ["daily plans", dailyPlansLoader],
    ["work logs", workLogsLoader],
    ["monthly work logs", workLogMonthLoader],
    ["weekly work logs", workLogWeekLoader],
    ["daily work log", workLogDateLoader],
    ["effort report", reportsLoader],
    ["planned versus actual", plannedVsActualLoader],
    ["daily planned versus actual", dailyComparisonLoader],
  ])("%s has no cost rate or password hash", async (_name, loader) => {
    const response = await (loader as unknown as RouteLoaderHandler)({
      request: new Request("http://localhost/?month=2026-07", {
        headers: { Cookie: cookie },
      }),
      params: { date: "2026-07-15" },
      context: buildContext(),
    });

    expect(response).not.toBeInstanceOf(Response);
    const payload = JSON.stringify(response);
    expect(payload).not.toContain(String(costRate));
    expect(payload).not.toContain("passwordHash");
  });
});
