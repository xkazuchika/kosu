// @vitest-environment node

import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { members } from "../../app/db/schema";
import type { DatabaseConnection, KosuDatabase } from "../../app/db/client";
import {
  createDailyWorkLog,
  deleteDailyWorkLog,
  findDailyWorkLogByMemberAndDate,
} from "../../app/db/repositories/daily-work-logs";
import { listAllocationsByWorkLog } from "../../app/db/repositories/effort-allocations";
import { createMember } from "../../app/db/repositories/members";
import { findMonthlyEffortSubmission } from "../../app/db/repositories/monthly-effort-submissions";
import {
  createProjectAssignment,
  removeProjectAssignment,
} from "../../app/db/repositories/project-assignments";
import {
  archiveProject,
  createProject,
} from "../../app/db/repositories/projects";
import { archiveTask, createTask } from "../../app/db/repositories/tasks";
import { listWeekDates } from "../../app/lib/time";
import { setEffortConfirmed } from "../support/monthly-cost-close-fixtures";
import { submitMonthlyEffort } from "../../app/services/monthly-effort-submission";
import { saveDailyEffortEntry } from "../../app/services/daily-effort-entry";
import {
  addEarlierWeekToDraft,
  getWeeklyEffortDraft,
  saveWeeklyEffortDraft,
  type WeeklyEffortDraft,
} from "../../app/services/weekly-effort-entry";
import { createTestDatabase } from "../db/helpers";

let connection: DatabaseConnection;
let db: KosuDatabase;
beforeEach(() => {
  connection = createTestDatabase();
  db = connection.db;
});
afterEach(() => connection.sqlite.close());

function setup() {
  const member = createMember(db, {
    displayName: "Taro",
    email: "taro@example.com",
    passwordHash: "hash",
  });
  db.update(members)
    .set({ createdAt: "2026-07-01T00:00:00.000Z" })
    .where(eq(members.id, member.id))
    .run();
  const project = createProject(db, {
    code: "P-1",
    name: "Project",
    projectType: "internal",
  });
  createProjectAssignment(db, { memberId: member.id, projectId: project.id });
  return { member, project };
}

function draft(memberProjectId: string): WeeklyEffortDraft {
  const dates = listWeekDates("2026-07-08");
  return {
    weekDate: dates[0],
    dates,
    totalWorkingHours: { [dates[0]]: "8", [dates[1]]: "9.5" },
    rows: [
      {
        key: "row",
        projectId: memberProjectId,
        taskId: "",
        note: "",
        allocationIds: {},
        hours: { [dates[0]]: "8", [dates[1]]: "9.5" },
      },
    ],
  };
}

describe("weekly effort entry", () => {
  test("invalidates only the successfully changed submitted months", () => {
    const { member, project } = setup();
    const input = draft(project.id);
    saveWeeklyEffortDraft(db, member.id, input);
    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-07",
      actorMemberId: member.id,
    });

    input.rows[0].hours[input.dates[0]] = "7.5";
    input.totalWorkingHours[input.dates[0]] = "7.5";
    saveWeeklyEffortDraft(db, member.id, input);

    expect(findMonthlyEffortSubmission(db, member.id, "2026-07")).toMatchObject(
      {
        status: "draft",
        invalidatedByMemberId: member.id,
      },
    );
  });

  test("saves multiple days atomically and reads them back as a reusable row", () => {
    const { member, project } = setup();
    expect(
      saveWeeklyEffortDraft(db, member.id, draft(project.id)),
    ).toMatchObject({ changedDates: 2 });
    const monday = findDailyWorkLogByMemberAndDate(
      db,
      member.id,
      "2026-07-06",
    )!;
    expect(listAllocationsByWorkLog(db, monday.id)[0].allocatedHours).toBe(8);
    const loaded = getWeeklyEffortDraft(db, member.id, "2026-07-08");
    expect(loaded.rows).toHaveLength(1);
    expect(loaded.rows[0].hours).toMatchObject({
      "2026-07-06": "8",
      "2026-07-07": "9.5",
    });
  });

  test("rolls back all days when one day is invalid", () => {
    const { member, project } = setup();
    const input = draft(project.id);
    input.rows[0].hours[input.dates[1]] = "1.1";
    expect(() => saveWeeklyEffortDraft(db, member.id, input)).toThrow(
      /2026-07-07/,
    );
    expect(
      findDailyWorkLogByMemberAndDate(db, member.id, input.dates[0]),
    ).toBeUndefined();
  });

  test("rejects impossible week dates and totals over 24 hours", () => {
    const { member, project } = setup();
    expect(() => getWeeklyEffortDraft(db, member.id, "2026-02-29")).toThrow(
      "週の基準日が不正",
    );

    const input = draft(project.id);
    input.totalWorkingHours[input.dates[1]] = "24.25";
    expect(() => saveWeeklyEffortDraft(db, member.id, input)).toThrow(
      /2026-07-07.*24h 以下/,
    );
    expect(
      findDailyWorkLogByMemberAndDate(db, member.id, input.dates[0]),
    ).toBeUndefined();
  });

  test("re-enters a cleared day through weekly save", () => {
    const { member, project } = setup();
    const original = createDailyWorkLog(db, {
      memberId: member.id,
      workDate: "2026-07-06",
      totalWorkingHours: 4,
    });
    deleteDailyWorkLog(db, original.id, "2026-07-07T00:00:00.000Z");

    saveWeeklyEffortDraft(db, member.id, draft(project.id));

    expect(
      findDailyWorkLogByMemberAndDate(db, member.id, "2026-07-06"),
    ).toMatchObject({ id: original.id, totalWorkingHours: 8 });
  });

  test("preserves persisted IDs when editing archived historical rows", () => {
    const { member, project } = setup();
    saveWeeklyEffortDraft(db, member.id, draft(project.id));
    archiveProject(db, project.id, new Date().toISOString());

    const loaded = getWeeklyEffortDraft(db, member.id, "2026-07-08");
    const mondayId = loaded.rows[0].allocationIds[loaded.dates[0]];
    loaded.rows[0].hours[loaded.dates[0]] = "7.5";
    saveWeeklyEffortDraft(db, member.id, loaded);

    const reloaded = getWeeklyEffortDraft(db, member.id, "2026-07-08");
    expect(reloaded.rows[0].allocationIds[reloaded.dates[0]]).toBe(mondayId);
    expect(reloaded.rows[0].hours[reloaded.dates[0]]).toBe("7.5");
  });

  test("rejects a cross-month week when an affected month is protected", () => {
    const { member, project } = setup();
    submitMonthlyEffort(db, {
      memberId: member.id,
      month: "2026-09",
      actorMemberId: member.id,
    });
    setEffortConfirmed(db, { month: "2026-09", actorMemberId: member.id });
    const dates = listWeekDates("2026-08-31");
    const input: WeeklyEffortDraft = {
      weekDate: dates[0],
      dates,
      totalWorkingHours: { [dates[0]]: "8", [dates[1]]: "8" },
      rows: [
        {
          key: "row",
          projectId: project.id,
          taskId: "",
          note: "",
          allocationIds: {},
          hours: { [dates[0]]: "8", [dates[1]]: "8" },
        },
      ],
    };
    expect(() => saveWeeklyEffortDraft(db, member.id, input)).toThrow();
    expect(
      findDailyWorkLogByMemberAndDate(db, member.id, dates[0]),
    ).toBeUndefined();
  });
});

describe("draft from an earlier week", () => {
  // 2026-07-06 から 07-12 が前の週、07-13 から 07-19 が入力する週。
  const target = "2026-07-15";
  const endOfWeek = "2026-07-19";

  function save(
    memberId: string,
    workDate: string,
    rows: {
      projectId: string;
      allocatedHours: number;
      taskId?: string;
      note?: string;
    }[],
    totalWorkingHours = rows.reduce((sum, row) => sum + row.allocatedHours, 0),
  ) {
    saveDailyEffortEntry(db, { memberId, workDate, totalWorkingHours, rows });
  }

  function addProject(memberId: string, code: string) {
    const project = createProject(db, {
      code,
      name: code,
      projectType: "internal",
    });
    const assignment = createProjectAssignment(db, {
      memberId,
      projectId: project.id,
    });
    return { project, assignment };
  }

  test("copies each weekday without saving and merges rows that differ only by note", () => {
    const { member, project } = setup();
    const task = createTask(db, { projectId: project.id, name: "設計" });
    const projectId = project.id;
    save(member.id, "2026-07-06", [
      { projectId, taskId: task.id, allocatedHours: 2, note: "会議" },
      { projectId, taskId: task.id, allocatedHours: 3.25, note: "資料" },
      { projectId, allocatedHours: 1 },
    ]);
    save(member.id, "2026-07-08", [{ projectId, allocatedHours: 7 }], 7.5);

    const result = addEarlierWeekToDraft(
      db,
      member.id,
      getWeeklyEffortDraft(db, member.id, target),
      endOfWeek,
    );

    expect(result).toMatchObject({
      sourceWeekDate: "2026-07-06",
      filledDates: 2,
      hasOmittedActuals: false,
    });
    expect(result.draft.totalWorkingHours).toMatchObject({
      "2026-07-13": "6.25",
      "2026-07-14": "",
      "2026-07-15": "7.5",
    });
    expect(result.draft.rows).toHaveLength(2);
    expect(result.draft.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          projectId,
          taskId: task.id,
          note: "",
          hours: { "2026-07-13": "5.25" },
        }),
        expect.objectContaining({
          projectId,
          taskId: "",
          note: "",
          hours: { "2026-07-13": "1", "2026-07-15": "7" },
        }),
      ]),
    );
    expect(getWeeklyEffortDraft(db, member.id, target).rows).toEqual([]);

    expect(saveWeeklyEffortDraft(db, member.id, result.draft)).toMatchObject({
      changedDates: 2,
    });
    expect(
      getWeeklyEffortDraft(db, member.id, target).totalWorkingHours,
    ).toMatchObject({ "2026-07-13": "6.25", "2026-07-15": "7.5" });
  });

  test("skips weeks without usable actuals and reports when none exist", () => {
    const { member, project } = setup();
    const empty = getWeeklyEffortDraft(db, member.id, target);
    expect(() =>
      addEarlierWeekToDraft(db, member.id, empty, endOfWeek),
    ).toThrow("以前の週に、下書きに使える実績がありません。");

    save(member.id, "2026-06-23", [
      { projectId: project.id, allocatedHours: 8 },
    ]);
    // 総稼働だけの日しかない週は使えない。
    createDailyWorkLog(db, {
      memberId: member.id,
      workDate: "2026-07-07",
      totalWorkingHours: 8,
    });
    // 入力する週より後の実績は使わない。
    save(member.id, "2026-07-21", [
      { projectId: project.id, allocatedHours: 1 },
    ]);

    const result = addEarlierWeekToDraft(db, member.id, empty, endOfWeek);
    expect(result.sourceWeekDate).toBe("2026-06-22");
    expect(result.draft.rows[0].hours).toEqual({ "2026-07-14": "8" });
  });

  test("fills only open days up to today and keeps saved and entered values", () => {
    const { member, project } = setup();
    const other = addProject(member.id, "P-2").project;
    for (const date of listWeekDates("2026-07-06").slice(0, 5)) {
      save(member.id, date, [{ projectId: project.id, allocatedHours: 8 }]);
    }
    // 月曜は保存済み、火曜は総稼働だけ保存済み、水曜は入力中。
    save(member.id, "2026-07-13", [
      { projectId: project.id, allocatedHours: 4, note: "保存済み" },
    ]);
    createDailyWorkLog(db, {
      memberId: member.id,
      workDate: "2026-07-14",
      totalWorkingHours: 5,
    });
    const current = getWeeklyEffortDraft(db, member.id, target);
    current.rows.push(
      {
        key: "typed",
        projectId: other.id,
        taskId: "",
        note: "入力中",
        allocationIds: {},
        hours: { "2026-07-15": "3" },
      },
      {
        key: "blank",
        projectId: "",
        taskId: "",
        note: "",
        allocationIds: {},
        hours: {},
      },
    );
    current.totalWorkingHours["2026-07-15"] = "3";

    const result = addEarlierWeekToDraft(db, member.id, current, "2026-07-16");

    expect(result.filledDates).toBe(2);
    expect(result.draft.totalWorkingHours).toMatchObject({
      "2026-07-13": "4",
      "2026-07-14": "5",
      "2026-07-15": "3",
      "2026-07-16": "8",
      "2026-07-17": "",
    });
    expect(
      result.draft.rows.map(({ note, hours }) => ({ note, hours })),
    ).toEqual([
      { note: "保存済み", hours: { "2026-07-13": "4" } },
      { note: "入力中", hours: { "2026-07-15": "3" } },
      { note: "", hours: { "2026-07-14": "8", "2026-07-16": "8" } },
    ]);

    // もう一度押しても、入った時間は増えず、行も重複しない。
    const again = addEarlierWeekToDraft(
      db,
      member.id,
      result.draft,
      "2026-07-17",
    );
    expect(again.filledDates).toBe(1);
    expect(again.draft.rows).toHaveLength(3);
    expect(again.draft.rows[2].hours).toEqual({
      "2026-07-14": "8",
      "2026-07-16": "8",
      "2026-07-17": "8",
    });
  });

  test("does not fill a day saved from another screen after the form was opened", () => {
    const { member, project } = setup();
    for (const date of ["2026-07-06", "2026-07-07"]) {
      save(member.id, date, [{ projectId: project.id, allocatedHours: 8 }]);
    }
    const stale = getWeeklyEffortDraft(db, member.id, target);
    save(member.id, "2026-07-13", [
      { projectId: project.id, allocatedHours: 2 },
    ]);

    const result = addEarlierWeekToDraft(db, member.id, stale, endOfWeek);
    expect(result.draft.rows[0].hours).toEqual({ "2026-07-14": "8" });

    saveWeeklyEffortDraft(db, member.id, result.draft);
    expect(getWeeklyEffortDraft(db, member.id, target).rows[0].hours).toEqual({
      "2026-07-13": "2",
      "2026-07-14": "8",
    });
  });

  test("omits unavailable projects and tasks but keeps the day's total", () => {
    const { member, project } = setup();
    const task = createTask(db, {
      projectId: project.id,
      name: "終了した作業",
    });
    const unassigned = addProject(member.id, "P-2");
    const archived = addProject(member.id, "P-3").project;
    save(member.id, "2026-07-06", [
      { projectId: project.id, allocatedHours: 5 },
      { projectId: project.id, taskId: task.id, allocatedHours: 1 },
      { projectId: unassigned.project.id, allocatedHours: 2 },
    ]);
    save(member.id, "2026-07-07", [
      { projectId: archived.id, allocatedHours: 8 },
    ]);
    archiveTask(db, task.id, "2026-07-10T00:00:00.000Z");
    removeProjectAssignment(
      db,
      unassigned.assignment.id,
      "2026-07-10T00:00:00.000Z",
    );
    archiveProject(db, archived.id, "2026-07-10T00:00:00.000Z");

    const result = addEarlierWeekToDraft(
      db,
      member.id,
      getWeeklyEffortDraft(db, member.id, target),
      endOfWeek,
    );
    expect(result).toMatchObject({ filledDates: 1, hasOmittedActuals: true });
    expect(result.draft.totalWorkingHours).toMatchObject({
      "2026-07-13": "8",
      "2026-07-14": "",
    });
    expect(result.draft.rows).toHaveLength(1);
    expect(result.draft.rows[0]).toMatchObject({
      projectId: project.id,
      hours: { "2026-07-13": "5" },
    });
  });

  test("rejects weeks without an open day", () => {
    const { member, project } = setup();
    save(member.id, "2026-07-06", [
      { projectId: project.id, allocatedHours: 8 },
    ]);
    save(member.id, "2026-07-13", [
      { projectId: project.id, allocatedHours: 8 },
    ]);
    const current = getWeeklyEffortDraft(db, member.id, target);

    expect(() =>
      addEarlierWeekToDraft(db, member.id, current, "2026-07-13"),
    ).toThrow("下書きを入れられる日がありません。");
    expect(() =>
      addEarlierWeekToDraft(
        db,
        member.id,
        { ...current, weekDate: "2026-07-07" },
        endOfWeek,
      ),
    ).toThrow("週の対象日が不正です。");
  });

  test("reads a protected source week but rejects a protected target month", () => {
    const { member, project } = setup();
    save(member.id, "2026-07-27", [
      { projectId: project.id, allocatedHours: 8 },
    ]);
    setEffortConfirmed(db, { month: "2026-07", actorMemberId: member.id });

    expect(
      addEarlierWeekToDraft(
        db,
        member.id,
        getWeeklyEffortDraft(db, member.id, "2026-08-10"),
        "2026-08-16",
      ).filledDates,
    ).toBe(1);
    // 7月27日から8月2日の週は、締めた7月を含む。
    let rejected: unknown;
    try {
      addEarlierWeekToDraft(
        db,
        member.id,
        getWeeklyEffortDraft(db, member.id, "2026-08-01"),
        "2026-08-16",
      );
    } catch (error) {
      rejected = error;
    }
    expect(rejected).toMatchObject({ status: 423 });
  });
});
