// @vitest-environment node

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createDatabaseConnection } from "../../app/db/client";
import { createDailyWorkLog } from "../../app/db/repositories/daily-work-logs";
import { createMember } from "../../app/db/repositories/members";
import { members, workspaceSettings } from "../../app/db/schema";
import { loader as dashboardLoader } from "../../app/routes/dashboard";
import {
  action as periodLocksAction,
  loader as periodLocksLoader,
} from "../../app/routes/period-locks";
import {
  action as workLogMonthAction,
  loader as workLogMonthLoader,
} from "../../app/routes/work-logs.month";
import { submitMonthlyEffort } from "../../app/services/monthly-effort-submission";
import {
  buildContext,
  setupAndLogin,
  type RouteActionHandler,
  type RouteLoaderHandler,
} from "./helpers";

let dataDir: string;
let originalDataDir: string | undefined;

beforeEach(() => {
  dataDir = mkdtempSync(path.join(os.tmpdir(), "kosu-month-end-"));
  originalDataDir = process.env.KOSU_DATA_DIR;
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  if (originalDataDir === undefined) delete process.env.KOSU_DATA_DIR;
  else process.env.KOSU_DATA_DIR = originalDataDir;
  rmSync(dataDir, { recursive: true, force: true });
});

/** 2026-10 から在籍するログイン中の1名と、同僚1名を用意する。 */
async function setup(now: string, role: "admin" | "member" = "admin") {
  vi.setSystemTime(new Date(now));
  const cookie = await setupAndLogin(dataDir, "password123", role);
  const connection = createDatabaseConnection();
  const user = connection.db
    .select()
    .from(members)
    .where(eq(members.email, "admin@example.com"))
    .get()!;
  const colleague = createMember(connection.db, {
    displayName: "同僚",
    email: "colleague@example.com",
    passwordHash: "unused",
  });
  connection.db.update(members).set({ createdAt: "2026-10-01 00:00:00" }).run();
  connection.sqlite.close();
  return { colleague, cookie, user };
}

function withDb<T>(
  run: (db: ReturnType<typeof createDatabaseConnection>["db"]) => T,
) {
  const { db, sqlite } = createDatabaseConnection();
  try {
    return run(db);
  } finally {
    sqlite.close();
  }
}

function submit(memberId: string, month: string) {
  withDb((db) =>
    submitMonthlyEffort(db, { memberId, month, actorMemberId: memberId }),
  );
}

function load(loader: unknown, cookie: string, url: string) {
  return (loader as RouteLoaderHandler)({
    request: new Request(`http://localhost${url}`, {
      headers: { Cookie: cookie },
    }),
    context: buildContext(),
  });
}

function post(
  action: unknown,
  cookie: string,
  url: string,
  fields: Record<string, string>,
) {
  return (action as RouteActionHandler)({
    request: new Request(`http://localhost${url}`, {
      method: "POST",
      headers: { Cookie: cookie },
      body: new URLSearchParams(fields),
    }),
    params: {},
    context: buildContext(),
  });
}

describe("members without an entry today", () => {
  test("administrator sees who has not entered today with a link to that day", async () => {
    // 東京では 2026-12-23（水）の朝。UTC ではまだ前日。
    const { colleague, cookie, user } = await setup("2026-12-22T22:00:00Z");
    withDb((db) => {
      db.update(workspaceSettings).set({ defaultTimezone: "Asia/Tokyo" }).run();
      createDailyWorkLog(db, {
        memberId: user.id,
        workDate: "2026-12-23",
        totalWorkingHours: 8,
      });
      createMember(db, {
        displayName: "退職者",
        email: "inactive@example.com",
        passwordHash: "unused",
        isActive: false,
      });
    });

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      timeZone: "Asia/Tokyo",
      teamInputStatus: {
        total: 2,
        withEntry: 1,
        missing: [
          {
            memberId: colleague.id,
            displayName: "同僚",
            href: `/work-logs/2026-12-23?memberId=${colleague.id}`,
          },
        ],
      },
    });
  });

  test("nobody is listed on a weekend", async () => {
    const { cookie } = await setup("2026-12-26T03:00:00Z");

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      teamInputStatus: { total: 2, withEntry: 0, missing: [] },
    });
  });

  test("member does not receive the team's input status", async () => {
    const { cookie } = await setup("2026-12-23T03:00:00Z", "member");

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      teamInputStatus: null,
    });
  });
});

describe("previous month reminder", () => {
  test("administrator keeps seeing the previous month until it is confirmed", async () => {
    const { colleague, cookie, user } = await setup("2027-01-04T03:00:00Z");
    submit(user.id, "2026-12");

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      currentMonth: "2027-01",
      previousMonth: {
        month: "2026-12",
        isOwnSubmissionMissing: false,
        team: {
          required: 2,
          submitted: 1,
          isInReview: false,
          drafts: [
            {
              memberId: colleague.id,
              href: `/work-logs/month?month=2026-12&memberId=${colleague.id}`,
            },
          ],
        },
      },
    });
    // 月を指定しなければ、締める対象の前月を開く。
    expect(
      await load(periodLocksLoader, cookie, "/period-locks"),
    ).toMatchObject({ month: "2026-12", monthTiming: "ended" });

    submit(colleague.id, "2026-12");
    await post(periodLocksAction, cookie, "/period-locks", {
      intent: "startEffortReview",
      month: "2026-12",
    });
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      previousMonth: { team: { isInReview: true, drafts: [] } },
    });
    await post(periodLocksAction, cookie, "/period-locks", {
      intent: "confirmEffort",
      month: "2026-12",
    });

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      previousMonth: null,
    });
    expect(
      await load(periodLocksLoader, cookie, "/period-locks"),
    ).toMatchObject({ month: "2027-01" });
  });

  test("member only sees their own missing submission", async () => {
    const { cookie, user } = await setup("2027-01-04T03:00:00Z", "member");

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      previousMonth: {
        month: "2026-12",
        isOwnSubmissionMissing: true,
        team: null,
      },
    });

    submit(user.id, "2026-12");
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      previousMonth: null,
    });
  });

  test("a month before anyone was registered is not shown", async () => {
    const { cookie } = await setup("2026-10-05T03:00:00Z");

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      currentMonth: "2026-10",
      previousMonth: null,
    });
  });
});

describe("missing weekdays", () => {
  test("are listed for submission and closing without blocking either", async () => {
    // 2026-12-04 は金曜日。12-05 と 12-06 は週末。
    const { colleague, cookie, user } = await setup("2026-12-07T03:00:00Z");
    withDb((db) => {
      for (const workDate of ["2026-12-01", "2026-12-02", "2026-12-07"]) {
        createDailyWorkLog(db, {
          memberId: user.id,
          workDate,
          totalWorkingHours: 0,
        });
      }
    });

    const url = "/work-logs/month?month=2026-12";
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: { missingWeekdays: ["2026-12-03", "2026-12-04"] },
    });

    submit(user.id, "2026-12");
    submit(colleague.id, "2026-12");
    const closing = (await load(
      periodLocksLoader,
      cookie,
      "/period-locks?month=2026-12",
    )) as {
      effortCompleteness: {
        blockers: unknown[];
        warnings: { memberId: string; detail: string }[];
      };
    };
    expect(closing.effortCompleteness.blockers).toEqual([]);
    expect(
      closing.effortCompleteness.warnings.find(
        (warning) => warning.memberId === user.id,
      )?.detail,
    ).toContain("2 日: 12-03、12-04");
  });

  test("days before a member started using the workspace are not listed", async () => {
    const { cookie, user } = await setup("2026-12-22T03:00:00Z");
    // UTC では 12-17 だが、東京では 12-18（金曜日）の登録。
    withDb((db) =>
      db
        .update(members)
        .set({ createdAt: "2026-12-17 23:00:00" })
        .where(eq(members.id, user.id))
        .run(),
    );

    const url = "/work-logs/month?month=2026-12";
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: {
        missingWeekdays: ["2026-12-18", "2026-12-21", "2026-12-22"],
      },
    });

    // 登録日より前から記録しているなら、最初の記録の日から数える。
    withDb((db) =>
      createDailyWorkLog(db, {
        memberId: user.id,
        workDate: "2026-12-16",
        totalWorkingHours: 0,
      }),
    );
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: {
        missingWeekdays: [
          "2026-12-17",
          "2026-12-18",
          "2026-12-21",
          "2026-12-22",
        ],
      },
    });
  });
});

describe("closing time", () => {
  test("a future month can be neither submitted nor closed", async () => {
    const { cookie } = await setup("2026-12-10T03:00:00Z");
    const url = "/work-logs/month?month=2027-01";

    expect(
      await post(workLogMonthAction, cookie, url, { intent: "submitMonth" }),
    ).toMatchObject({ error: expect.stringContaining("まだ始まっていない") });
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: { status: "draft", isFutureMonth: true },
    });
    expect(
      await post(periodLocksAction, cookie, "/period-locks", {
        intent: "startEffortReview",
        month: "2027-01",
        confirmEarlyClose: "on",
      }),
    ).toMatchObject({ error: expect.stringContaining("まだ始まっていない") });
  });

  test("closing before the last day requires acknowledgement", async () => {
    const { colleague, cookie, user } = await setup("2026-12-30T03:00:00Z");
    submit(user.id, "2026-12");
    submit(colleague.id, "2026-12");
    const fields = { intent: "startEffortReview", month: "2026-12" };
    const effortStatus = async () =>
      (
        (await load(
          periodLocksLoader,
          cookie,
          "/period-locks?month=2026-12",
        )) as { periodState: { effortStatus: string } }
      ).periodState.effortStatus;

    expect(
      await post(periodLocksAction, cookie, "/period-locks", fields),
    ).toMatchObject({ error: expect.stringContaining("まだ終わっていません") });
    expect(await effortStatus()).toBe("open");

    expect(
      await post(periodLocksAction, cookie, "/period-locks", {
        ...fields,
        confirmEarlyClose: "on",
      }),
    ).toMatchObject({ success: expect.any(String) });
    expect(await effortStatus()).toBe("in_review");
  });

  test("the last day of the month needs no acknowledgement", async () => {
    const { colleague, cookie, user } = await setup("2026-12-31T03:00:00Z");
    submit(user.id, "2026-12");
    submit(colleague.id, "2026-12");

    expect(
      await post(periodLocksAction, cookie, "/period-locks", {
        intent: "startEffortReview",
        month: "2026-12",
      }),
    ).toMatchObject({ success: expect.any(String) });
  });
});
