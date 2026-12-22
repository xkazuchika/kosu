// @vitest-environment node

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import {
  createStaticHandler,
  createStaticRouter,
  StaticRouterProvider,
} from "react-router";

import { createDatabaseConnection } from "../../app/db/client";
import { upsertDailyAllocationPlan } from "../../app/db/repositories/daily-allocation-plans";
import { createDailyWorkLog } from "../../app/db/repositories/daily-work-logs";
import { createEffortAllocation } from "../../app/db/repositories/effort-allocations";
import {
  createMember,
  findMemberByEmail,
} from "../../app/db/repositories/members";
import { createProject } from "../../app/db/repositories/projects";
import DailyPlannedVsActual, {
  loader,
} from "../../app/routes/reports.daily-planned-vs-actual";
import { setEffortConfirmed } from "../support/monthly-cost-close-fixtures";
import { setupAndLogin } from "./helpers";

const route = "/reports/daily-planned-vs-actual";
let dataDir: string;
let originalDataDir: string | undefined;

beforeEach(() => {
  originalDataDir = process.env.KOSU_DATA_DIR;
  dataDir = mkdtempSync(path.join(os.tmpdir(), "kosu-daily-report-"));
});

afterEach(() => {
  if (originalDataDir === undefined) delete process.env.KOSU_DATA_DIR;
  else process.env.KOSU_DATA_DIR = originalDataDir;
  rmSync(dataDir, { recursive: true, force: true });
});

function withDatabase<T>(
  run: (db: ReturnType<typeof createDatabaseConnection>["db"]) => T,
) {
  const connection = createDatabaseConnection();
  try {
    return run(connection.db);
  } finally {
    connection.sqlite.close();
  }
}

/** 2026-06 に、本人（ログイン中）と別メンバーの予定と実績を用意する。 */
function seedJune() {
  return withDatabase((db) => {
    const self = findMemberByEmail(db, "admin@example.com")!;
    const other = createMember(db, {
      displayName: "退職 花子",
      email: "other@example.com",
      passwordHash: "x",
      hourlyCostRate: 98765,
      isActive: false,
    });
    const project = createProject(db, {
      code: "P-1",
      name: "改修案件",
      projectType: "billable",
      revenueOrBudgetAmount: 87654321,
    });
    const plan = (memberId: string, planDate: string, plannedHours: number) =>
      upsertDailyAllocationPlan(db, {
        memberId,
        projectId: project.id,
        planDate,
        plannedHours,
      });
    const record = (
      memberId: string,
      workDate: string,
      totalWorkingHours: number,
      allocatedHours: number,
    ) => {
      const workLog = createDailyWorkLog(db, {
        memberId,
        workDate,
        totalWorkingHours,
      });
      createEffortAllocation(db, {
        dailyWorkLogId: workLog.id,
        memberId,
        projectId: project.id,
        allocatedHours,
        hourlyCostRateSnapshot: 98765,
      });
    };

    plan(self.id, "2026-06-01", 8);
    record(self.id, "2026-06-01", 8, 7.5);
    plan(self.id, "2026-06-02", 8);
    record(self.id, "2026-06-06", 4, 4);

    plan(other.id, "2026-06-01", 3);
    record(other.id, "2026-06-01", 5, 5);
    return { selfId: self.id, otherId: other.id };
  });
}

function load(cookie: string, search = "") {
  return loader({
    request: new Request(`http://localhost${route}${search}`, {
      headers: cookie ? { Cookie: cookie } : undefined,
    }),
  });
}

async function renderPage(cookie: string, search: string) {
  const handler = createStaticHandler([
    { path: route, loader, Component: DailyPlannedVsActual },
  ]);
  const context = await handler.query(
    new Request(`http://localhost${route}${search}`, {
      headers: { Cookie: cookie },
    }),
  );
  if (context instanceof Response) throw context;
  const html = renderToStaticMarkup(
    <StaticRouterProvider
      context={context}
      hydrate={false}
      router={createStaticRouter(handler.dataRoutes, context)}
    />,
  );
  return html.replaceAll("<!-- -->", "").replaceAll("&amp;", "&");
}

test("the report requires authentication", async () => {
  await setupAndLogin(dataDir, "password123");
  await expect(load("")).rejects.toMatchObject({ status: 401 });
});

test("a member sees only their own comparison", async () => {
  const cookie = await setupAndLogin(dataDir, "password123", "member");
  const { selfId, otherId } = seedJune();

  const data = await load(cookie, `?month=2026-06&memberId=${otherId}`);

  expect(data.targetMember.id).toBe(selfId);
  expect(data.members).toEqual([]);
  expect(data.summary).toMatchObject({
    plannedHours: 16,
    actualHours: 11.5,
    variance: -4.5,
  });
  expect(JSON.stringify(data)).not.toContain(otherId);
});

test("an administrator selects any member, including inactive ones", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");
  const { otherId } = seedJune();

  const data = await load(cookie, `?month=2026-06&memberId=${otherId}`);

  expect(data.targetMember).toMatchObject({ id: otherId, isActive: false });
  expect(data.members).toHaveLength(2);
  expect(data.summary).toMatchObject({
    plannedHours: 3,
    actualHours: 5,
    variance: 2,
  });
  await expect(load(cookie, "?memberId=missing")).rejects.toMatchObject({
    status: 404,
  });
});

test("a missing or invalid month falls back to the workspace month", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");

  const fallback = await load(cookie);
  expect(fallback.month).toBe(fallback.today.slice(0, 7));
  expect((await load(cookie, "?month=2026-13")).month).toBe(fallback.month);
});

test("a confirmed month stays readable and shows its state", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");
  const { selfId } = seedJune();
  withDatabase((db) =>
    setEffortConfirmed(db, { month: "2026-06", actorMemberId: selfId }),
  );

  const data = await load(cookie, "?month=2026-06");

  expect(data.closeStatus).toBe("confirmed");
  expect(data.summary.plannedHours).toBe(16);
});

test("no financial values are sent to the browser", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");
  const { otherId } = seedJune();

  const data = await load(cookie, `?month=2026-06&memberId=${otherId}`);

  expect(JSON.stringify(data)).not.toMatch(
    /98765|87654321|cost|revenue|budget|password/i,
  );
});

test("the page explains each day in words and links to its entry", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");
  seedJune();

  const html = await renderPage(cookie, "?month=2026-06");
  const row = (date: string) =>
    html.split("<tr").find((part) => part.includes(`/work-logs/${date}`))!;

  expect(row("2026-06-01")).toContain("-0.5h");
  expect(row("2026-06-01")).toContain("未配賦 0.5h");
  expect(row("2026-06-02")).toContain("実績未入力");
  expect(row("2026-06-06")).toContain("+4h");
  expect(row("2026-06-06")).toContain("予定なし");
  expect(row("2026-06-01")).toContain('href="/work-logs/2026-06-01"');
  expect(html).toContain('href="/reports/planned-vs-actual?month=2026-06"');
});

test("links keep the member an administrator is viewing", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");
  const { otherId } = seedJune();

  const html = await renderPage(cookie, `?month=2026-06&memberId=${otherId}`);

  expect(html).toContain(`/work-logs/2026-06-01?memberId=${otherId}`);
  expect(html).toContain("退職 花子（無効）");
});

test("a month without daily plans guides the user instead of comparing", async () => {
  const cookie = await setupAndLogin(dataDir, "password123");
  const { otherId } = seedJune();

  const html = await renderPage(cookie, `?month=2026-05&memberId=${otherId}`);

  expect(html).toContain("この月の日別予定がありません");
  expect(html).not.toContain("<table");
  expect(html).toContain(`/daily-plans?month=2026-05&memberId=${otherId}`);
  expect(html).toContain("月次のレポートを見る");
});
