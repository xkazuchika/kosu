// @vitest-environment node

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createDatabaseConnection } from "../../app/db/client";
import {
  createDailyWorkLog,
  listDailyWorkLogsByMemberAndMonth,
} from "../../app/db/repositories/daily-work-logs";
import { createMember } from "../../app/db/repositories/members";
import {
  members,
  monthlyCostCloses,
  workspaceSettings,
} from "../../app/db/schema";
import { loader as dashboardLoader } from "../../app/routes/dashboard";
import { action as editMemberAction } from "../../app/routes/members.$id";
import { action as newMemberAction } from "../../app/routes/members.new";
import {
  action as periodLocksAction,
  loader as periodLocksLoader,
} from "../../app/routes/period-locks";
import {
  action as workLogMonthAction,
  loader as workLogMonthLoader,
} from "../../app/routes/work-logs.month";
import { getDashboardData } from "../../app/services/dashboard";
import { listRequiredMonthlyEffortMembers } from "../../app/services/monthly-effort-requirements";
import { startMonthlyEffortReview } from "../../app/services/monthly-effort-close";
import {
  returnMonthlyEffort,
  submitMonthlyEffort,
} from "../../app/services/monthly-effort-submission";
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

describe("member start date", () => {
  const values = {
    displayName: "来月の人",
    email: "next@example.com",
    role: "member",
    password: "password123",
  };
  const findNew = () =>
    withDb((db) =>
      db.select().from(members).where(eq(members.email, values.email)).get(),
    )!;
  const requiredIds = (month: string) =>
    withDb((db) =>
      listRequiredMonthlyEffortMembers(db, month).map((member) => member.id),
    );

  test("someone registered ahead is asked for nothing until they start", async () => {
    const { cookie } = await setup("2026-12-30T03:00:00Z");
    await post(newMemberAction, cookie, "/members/new", {
      ...values,
      startDate: "2027-01-05",
    });
    const { id } = findNew();

    expect(requiredIds("2026-12")).not.toContain(id);
    expect(requiredIds("2027-01")).toContain(id);
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      teamInputStatus: { total: 2 },
    });

    // 2027-01-05 は火曜日。それより前の平日は未入力に数えない。
    vi.setSystemTime(new Date("2027-01-06T03:00:00Z"));
    expect(
      await load(
        workLogMonthLoader,
        cookie,
        `/work-logs/month?month=2027-01&memberId=${id}`,
      ),
    ).toMatchObject({
      submission: {
        isRequired: true,
        missingWeekdays: ["2027-01-05", "2027-01-06"],
      },
    });
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      teamInputStatus: { total: 3 },
    });
  });

  test("records before the start date still require a submission", async () => {
    const { cookie } = await setup("2026-12-22T03:00:00Z");
    await post(newMemberAction, cookie, "/members/new", {
      ...values,
      startDate: "2027-01-12",
    });
    const { id } = findNew();
    withDb((db) =>
      createDailyWorkLog(db, {
        memberId: id,
        workDate: "2026-12-22",
        totalWorkingHours: 0,
      }),
    );

    expect(requiredIds("2026-12")).toContain(id);
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      teamInputStatus: { total: 3, withEntry: 1 },
    });
  });

  test("without a start date, the registration day in the workspace time zone counts", async () => {
    // UTC では 10-31、東京では 11-01 の登録。
    const { cookie, user } = await setup("2026-12-22T03:00:00Z");
    withDb((db) => {
      db.update(workspaceSettings).set({ defaultTimezone: "Asia/Tokyo" }).run();
      db.update(members)
        .set({ createdAt: "2026-10-31 20:00:00" })
        .where(eq(members.id, user.id))
        .run();
    });
    expect(cookie).toBeTruthy();
    expect(requiredIds("2026-10")).not.toContain(user.id);
    expect(requiredIds("2026-11")).toContain(user.id);
  });

  test("the date is validated and cannot reach back into a closed month", async () => {
    const { colleague, cookie } = await setup("2026-12-22T03:00:00Z");
    expect(
      await post(newMemberAction, cookie, "/members/new", {
        ...values,
        startDate: "2027-02-30",
      }),
    ).toMatchObject({ error: expect.stringContaining("実在する日付") });

    withDb((db) =>
      db
        .insert(monthlyCostCloses)
        .values({ id: "close", month: "2026-09", effortStatus: "confirmed" })
        .run(),
    );
    expect(
      await post(newMemberAction, cookie, "/members/new", {
        ...values,
        startDate: "2026-09-01",
      }),
    ).toMatchObject({ error: expect.stringContaining("2026-09 は締めが") });
    expect(findNew()).toBeUndefined();

    const edit = (startDate: string) =>
      (editMemberAction as unknown as RouteActionHandler)({
        request: new Request(`http://localhost/members/${colleague.id}`, {
          method: "POST",
          headers: { Cookie: cookie },
          body: new URLSearchParams({
            displayName: "同僚",
            email: "colleague@example.com",
            role: "member",
            startDate,
          }),
        }),
        params: { id: colleague.id },
        context: buildContext(),
      });
    expect(await edit("2026-08-01")).toMatchObject({
      error: expect.stringContaining("2026-09 は締めが"),
    });
    await edit("2026-11-01");
    expect(requiredIds("2026-10")).not.toContain(colleague.id);
    await edit("");
    expect(requiredIds("2026-10")).toContain(colleague.id);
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

describe("returned submissions", () => {
  const monthUrl = "/work-logs/month?month=2026-11";

  /** 本人（ログイン中のメンバー）の 2026-11 を、同僚の管理者が差し戻す。 */
  async function setupReturned() {
    const context = await setup("2027-01-04T03:00:00Z", "member");
    submit(context.user.id, "2026-11");
    withDb((db) => {
      db.update(members)
        .set({ role: "admin" })
        .where(eq(members.id, context.colleague.id))
        .run();
      returnMonthlyEffort(db, {
        memberId: context.user.id,
        month: "2026-11",
        actorMemberId: context.colleague.id,
        reason: " 11/10 の案件を確認してください ",
      });
    });
    return context;
  }

  test("administrator returns a submitted month without changing effort", async () => {
    const { colleague, cookie, user } = await setup("2026-12-10T03:00:00Z");
    withDb((db) =>
      createDailyWorkLog(db, {
        memberId: colleague.id,
        workDate: "2026-11-10",
        totalWorkingHours: 0,
      }),
    );
    submit(colleague.id, "2026-11");
    const url = `${monthUrl}&memberId=${colleague.id}`;

    expect(
      await post(workLogMonthAction, cookie, url, {
        intent: "returnMonth",
        reason: "  ",
      }),
    ).toMatchObject({ error: expect.stringContaining("理由") });
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: { status: "submitted", returnReason: null },
    });

    await post(workLogMonthAction, cookie, url, {
      intent: "returnMonth",
      reason: "11/10 を確認",
    });
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: {
        status: "draft",
        submittedAt: null,
        invalidatedByMemberId: user.id,
        returnReason: "11/10 を確認",
      },
    });
    expect(
      withDb((db) =>
        listDailyWorkLogsByMemberAndMonth(db, colleague.id, "2026-11"),
      ),
    ).toHaveLength(1);

    // 下書きの月は差し戻せず、前の理由も変わらない。
    expect(
      await post(workLogMonthAction, cookie, url, {
        intent: "returnMonth",
        reason: "別の理由",
      }),
    ).toMatchObject({ error: expect.stringContaining("提出済みではない") });
    expect(await load(workLogMonthLoader, cookie, url)).toMatchObject({
      submission: { returnReason: "11/10 を確認" },
    });
  });

  test("a month in review cannot be returned", async () => {
    const { colleague, cookie, user } = await setup("2026-12-10T03:00:00Z");
    submit(user.id, "2026-11");
    submit(colleague.id, "2026-11");
    withDb((db) =>
      startMonthlyEffortReview(db, {
        month: "2026-11",
        actorMemberId: user.id,
      }),
    );

    await expect(
      post(workLogMonthAction, cookie, monthUrl, {
        intent: "returnMonth",
        reason: "確認",
      }),
    ).rejects.toMatchObject({ status: 423 });
  });

  test("a member cannot return a submission, even their own", async () => {
    const { cookie, user } = await setup("2026-12-10T03:00:00Z", "member");
    submit(user.id, "2026-11");

    await expect(
      post(workLogMonthAction, cookie, monthUrl, {
        intent: "returnMonth",
        reason: "確認",
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(await load(workLogMonthLoader, cookie, monthUrl)).toMatchObject({
      submission: { status: "submitted" },
    });
  });

  test("the reason stays while correcting and clears on a later effort change", async () => {
    const { cookie } = await setupReturned();
    const saveTotal = (hours: string) =>
      post(workLogMonthAction, cookie, monthUrl, {
        intent: "saveTotals",
        date: "2026-11-10",
        totalWorkingHours: hours,
      });
    const reason = "11/10 の案件を確認してください";

    // 前月より古い月でも案内する。
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      returnedMonths: [{ month: "2026-11", reason }],
      previousMonth: { month: "2026-12" },
    });

    await saveTotal("8");
    await saveTotal("0");
    expect(await load(workLogMonthLoader, cookie, monthUrl)).toMatchObject({
      submission: { status: "draft", returnReason: reason },
    });

    await post(workLogMonthAction, cookie, monthUrl, { intent: "submitMonth" });
    expect(await load(workLogMonthLoader, cookie, monthUrl)).toMatchObject({
      submission: { status: "submitted", returnReason: reason },
    });
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      returnedMonths: [],
    });

    await saveTotal("8");
    expect(await load(workLogMonthLoader, cookie, monthUrl)).toMatchObject({
      submission: { status: "draft", returnReason: null },
    });
    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      returnedMonths: [],
    });
  });

  test("a returned previous month is announced once and only to its owner", async () => {
    const { colleague, cookie, user } = await setupReturned();
    vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));

    expect(await load(dashboardLoader, cookie, "/dashboard")).toMatchObject({
      returnedMonths: [{ month: "2026-11" }],
      previousMonth: null,
    });
    withDb((db) => {
      expect(getDashboardData(db, colleague)).toMatchObject({
        returnedMonths: [],
      });
      // 締めが始まった月は本人が直せないため、案内しない。
      db.insert(monthlyCostCloses)
        .values({ id: "close", month: "2026-11", effortStatus: "in_review" })
        .run();
      expect(getDashboardData(db, user).returnedMonths).toEqual([]);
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
