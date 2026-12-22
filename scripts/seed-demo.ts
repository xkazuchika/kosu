import { mkdirSync } from "node:fs";

import { and, eq } from "drizzle-orm";

import { createDatabaseConnection, runMigrations } from "../app/db/client";
import { resolveDatabaseConfig } from "../app/db/config";
import {
  findDailyAllocationPlan,
  upsertDailyAllocationPlan,
} from "../app/db/repositories/daily-allocation-plans";
import {
  createDailyWorkLog,
  findDailyWorkLogByMemberAndDate,
} from "../app/db/repositories/daily-work-logs";
import {
  createEffortAllocation,
  listAllocationsByWorkLog,
} from "../app/db/repositories/effort-allocations";
import {
  createMemberMonthlyCapacity,
  findCapacityByMemberAndMonth,
} from "../app/db/repositories/member-monthly-capacities";
import {
  createMember,
  findMemberByEmail,
} from "../app/db/repositories/members";
import {
  createMonthlyPlan,
  findMonthlyPlan,
} from "../app/db/repositories/monthly-plans";
import { createProject } from "../app/db/repositories/projects";
import { createProjectAssignment } from "../app/db/repositories/project-assignments";
import {
  createWorkspace,
  findWorkspace,
} from "../app/db/repositories/workspace";
import { projectAssignments, projects } from "../app/db/schema";
import { hashPassword } from "../app/lib/password";
import {
  getCalendarDate,
  getCalendarMonth,
  isWeekendDate,
  listMonthDates,
} from "../app/lib/time";

async function seed() {
  if (process.env.NODE_ENV === "production") {
    console.error("本番環境では demo seed を実行できません。");
    process.exit(1);
  }

  const config = resolveDatabaseConfig();
  mkdirSync(config.dataDir, { recursive: true });
  const { db, sqlite } = createDatabaseConnection(config.databaseUrl);
  runMigrations({ db, sqlite });

  const workspace = findWorkspace(db);

  if (!workspace) {
    createWorkspace(db, {
      displayName: "Demo Workspace",
      defaultTimezone: "Asia/Tokyo",
    });
  }

  const adminEmail = "admin@example.com";
  let admin = findMemberByEmail(db, adminEmail);

  if (!admin) {
    admin = createMember(db, {
      email: adminEmail,
      displayName: "山田 太郎",
      passwordHash: await hashPassword("password123"),
      role: "admin",
      departmentName: "Engineering",
      hourlyCostRate: 5000,
    });
  }

  const memberEmail = "member@example.com";
  let member = findMemberByEmail(db, memberEmail);

  if (!member) {
    member = createMember(db, {
      email: memberEmail,
      displayName: "佐藤 花子",
      passwordHash: await hashPassword("password123"),
      role: "member",
      departmentName: "Engineering",
      hourlyCostRate: 4000,
    });
  }

  const projectDefinitions = [
    {
      code: "INTERNAL",
      name: "社内業務",
      projectType: "internal" as const,
      effortBudgetHours: 240,
    },
    {
      code: "WEBSITE",
      name: "コーポレートサイト改修",
      projectType: "billable" as const,
      effortBudgetHours: 480,
    },
    {
      code: "CONSULT",
      name: "業務改善コンサルティング",
      projectType: "billable" as const,
      effortBudgetHours: 320,
    },
  ];
  // 「今日」はワークスペースと同じタイムゾーンで決める。
  const timeZone = "Asia/Tokyo";
  const now = new Date();
  const month = getCalendarMonth(now, timeZone);
  const today = getCalendarDate(now, timeZone);

  // 担当者ごとの案件別の月次予定、平日1日あたりの予定と実績の配分（5日周期）。
  const people = [
    {
      person: member,
      capacityHours: 160,
      plans: { WEBSITE: 80, CONSULT: 40, INTERNAL: 24 },
      dailyPlan: {
        WEBSITE: [4, 4, 5, 4, 4],
        CONSULT: [3, 3, 2, 2, 3],
        INTERNAL: [1, 1, 1, 1, 1],
      },
      daily: {
        WEBSITE: [5, 4, 6, 5, 3],
        CONSULT: [2, 3, 1, 2, 4],
        INTERNAL: [1, 1, 1, 1, 1],
      },
    },
    {
      person: admin,
      capacityHours: 160,
      plans: { WEBSITE: 24, CONSULT: 64, INTERNAL: 40 },
      dailyPlan: {
        WEBSITE: [1, 1, 2, 1, 1],
        CONSULT: [4, 4, 4, 4, 4],
        INTERNAL: [3, 3, 3, 3, 3],
      },
      daily: {
        WEBSITE: [1, 2, 1, 0, 2],
        CONSULT: [4, 3, 5, 5, 3],
        INTERNAL: [3, 3, 2, 3, 3],
      },
    },
  ] as const;
  const notes = {
    WEBSITE: "画面の実装とレビュー",
    CONSULT: "業務ヒアリングと資料作成",
    INTERNAL: "定例会議・事務作業",
  } as const;

  const projectsByCode = new Map<string, typeof projects.$inferSelect>();

  for (const definition of projectDefinitions) {
    const { code } = definition;
    let project = db
      .select()
      .from(projects)
      .where(eq(projects.code, code))
      .get();

    if (!project) {
      project = createProject(db, {
        code,
        name: definition.name,
        projectType: definition.projectType,
        revenueOrBudgetAmount: code === "INTERNAL" ? 0 : 1_000_000,
        effortBudgetHours: definition.effortBudgetHours,
      });
    } else if (project.effortBudgetHours === null) {
      project = db
        .update(projects)
        .set({ effortBudgetHours: definition.effortBudgetHours })
        .where(eq(projects.id, project.id))
        .returning()
        .get();
    }

    projectsByCode.set(code, project);

    for (const { person, plans } of people) {
      const existing = db
        .select()
        .from(projectAssignments)
        .where(
          and(
            eq(projectAssignments.memberId, person.id),
            eq(projectAssignments.projectId, project.id),
          ),
        )
        .get();

      if (!existing) {
        createProjectAssignment(db, {
          memberId: person.id,
          projectId: project.id,
          assignmentRole: "Engineer",
        });
      }

      if (!findMonthlyPlan(db, person.id, project.id, month, "Engineer")) {
        createMonthlyPlan(db, {
          memberId: person.id,
          projectId: project.id,
          month,
          assignmentRole: "Engineer",
          plannedHours: plans[code],
          hourlyCostRateSnapshot: person.hourlyCostRate,
        });
      }
    }
  }

  const weekdays = listMonthDates(month).filter((date) => !isWeekendDate(date));

  // 日別予定は月末までの平日に入れる。実績とは案件の配分と、一部の日の合計が違う。
  for (const { person, dailyPlan } of people) {
    for (const [index, planDate] of weekdays.entries()) {
      for (const { code } of projectDefinitions) {
        const project = projectsByCode.get(code);
        if (
          !project ||
          findDailyAllocationPlan(db, person.id, planDate, project.id)
        )
          continue;

        upsertDailyAllocationPlan(db, {
          memberId: person.id,
          projectId: project.id,
          planDate,
          plannedHours: dailyPlan[code][index % 5],
        });
      }
    }
  }

  // 月初から昨日までの平日に実績を入れる。今日は未入力のまま残す。
  const pastWeekdays = weekdays.filter((date) => date < today);
  // 直近から2番目の平日は、総稼働に対して0.5hを未割当のままにして警告の例を作る。
  const unbalancedDate = pastWeekdays.at(-2);

  for (const { person, capacityHours, daily } of people) {
    if (!findCapacityByMemberAndMonth(db, person.id, month)) {
      createMemberMonthlyCapacity(db, {
        memberId: person.id,
        month,
        capacityHours,
      });
    }

    pastWeekdays.forEach((workDate, index) => {
      const hoursByCode = projectDefinitions.map(({ code }) => ({
        code,
        hours: daily[code][index % 5],
      }));
      const allocated = hoursByCode.reduce((sum, { hours }) => sum + hours, 0);
      const unbalanced = person.id === member.id && workDate === unbalancedDate;

      let workLog = findDailyWorkLogByMemberAndDate(db, person.id, workDate);

      if (!workLog) {
        workLog = createDailyWorkLog(db, {
          memberId: person.id,
          workDate,
          totalWorkingHours: unbalanced ? allocated + 0.5 : allocated,
        });
      }

      if (listAllocationsByWorkLog(db, workLog.id).length > 0) return;

      for (const { code, hours } of hoursByCode) {
        const project = projectsByCode.get(code);
        if (!project || hours === 0) continue;

        createEffortAllocation(db, {
          dailyWorkLogId: workLog.id,
          memberId: person.id,
          projectId: project.id,
          allocatedHours: hours,
          note: notes[code],
          hourlyCostRateSnapshot: person.hourlyCostRate,
        });
      }
    });
  }

  sqlite.close();
  console.log("Demo seed completed.");
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
