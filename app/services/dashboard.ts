import type { KosuDatabase } from "~/db/client";
import {
  findDailyWorkLogByMemberAndDate,
  listDailyWorkLogsByMemberAndMonth,
  listDailyWorkLogsByMonth,
} from "~/db/repositories/daily-work-logs";
import {
  listAllocationsByProject,
  listAllocationsByWorkLog,
} from "~/db/repositories/effort-allocations";
import { findCapacityByMemberAndMonth } from "~/db/repositories/member-monthly-capacities";
import { listMembers } from "~/db/repositories/members";
import {
  listMonthlyPlansByMemberAndMonth,
  listMonthlyPlansByProject,
} from "~/db/repositories/monthly-plans";
import { listActiveAssignmentsByMember } from "~/db/repositories/project-assignments";
import {
  findProjectById,
  listActiveProjects,
  type ProjectType,
} from "~/db/repositories/projects";
import { isWeekendDate } from "~/lib/time";
import { getOverdueAutomaticBackup } from "~/services/automatic-backup-status";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import { getEffortStartDate } from "~/services/monthly-effort-requirements";
import {
  getMonthlyEffortSubmissionState,
  getMonthlyEffortSubmissionSummary,
  listReturnedMonths,
} from "~/services/monthly-effort-submission";
import { getUnconfirmedPreviousMonth } from "~/services/previous-month-closing";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

export type MemberLink = {
  memberId: string;
  displayName: string;
  href: string;
};

type TeamSubmissionStatus = {
  required: number;
  submitted: number;
  drafts: MemberLink[];
};

export type DashboardData = {
  isAdmin: boolean;
  today: string;
  currentMonth: string;
  timeZone: string;
  todayInput: {
    hasEntry: boolean;
    totalWorkingHours: number;
    allocatedHours: number;
  };
  monthlySummary: {
    capacityHours: number | null;
    plannedHours: number;
    actualHours: number;
    unallocatedHours: number;
  };
  assignedProjects: { id: string; name: string; code: string }[];
  incompleteAllocationsCount: number;
  closeStatus: "open" | "in_review" | "confirmed" | "approved";
  monthlySubmission: {
    isRequired: boolean;
    status: "draft" | "submitted";
    submittedAt: string | null;
  };
  /** 管理者から差し戻され、まだ再提出していない本人の月。 */
  returnedMonths: { month: string; reason: string }[];
  /** 前月の締め残し。本人の未提出か、管理者が確定していない場合だけ入る。 */
  previousMonth: {
    month: string;
    isOwnSubmissionMissing: boolean;
    team: (TeamSubmissionStatus & { isInReview: boolean }) | null;
  } | null;
  /** 自動バックアップが48時間以上成功していないとき。管理者にだけ含める。 */
  overdueBackup: { lastSuccessAt: string | null } | null;
  teamSubmissionStatus: TeamSubmissionStatus | null;
  teamInputStatus: {
    total: number;
    withEntry: number;
    withIncompleteAllocation: number;
    /** 今日の記録がないメンバー。土日は休みが普通なので空にする。 */
    missing: MemberLink[];
  } | null;
  projectSummaries:
    | {
        id: string;
        name: string;
        code: string;
        projectType: ProjectType;
        plannedHours: number;
        actualHours: number;
      }[]
    | null;
  overplannedMembers:
    | {
        memberId: string;
        displayName: string;
        capacityHours: number;
        plannedHours: number;
        overplannedHours: number;
      }[]
    | null;
};

/** ダッシュボードの表示内容。チーム全体の集計は管理者にだけ含める。 */
export function getDashboardData(
  db: KosuDatabase,
  member: { id: string; role: string },
): DashboardData {
  const { today, currentMonth, timeZone } = getWorkspaceCalendarContext(db);
  const isAdmin = member.role === "admin";

  const todayLog = findDailyWorkLogByMemberAndDate(db, member.id, today);
  const monthLogs = listDailyWorkLogsByMemberAndMonth(
    db,
    member.id,
    currentMonth,
  );
  const monthEntries = monthLogs.map((log) => ({
    totalWorkingHours: log.totalWorkingHours,
    allocatedHours: getAllocatedHours(db, log.id),
  }));
  const capacity = findCapacityByMemberAndMonth(db, member.id, currentMonth);
  const actualHours = sumHours(monthEntries, "allocatedHours");
  const plannedHours = sumHours(
    listMonthlyPlansByMemberAndMonth(db, member.id, currentMonth),
    "plannedHours",
  );
  const assignedProjects = listActiveAssignmentsByMember(db, member.id)
    .map((a) => findProjectById(db, a.projectId))
    .filter(
      (p): p is NonNullable<typeof p> => p !== undefined && !p.isArchived,
    );

  const incompleteAllocationsCount = monthEntries.filter(
    (entry) => entry.totalWorkingHours !== entry.allocatedHours,
  ).length;

  const closeState = getMonthlyPeriodState(db, currentMonth);
  const submissionSummary = getMonthlyEffortSubmissionSummary(db, currentMonth);
  const memberSubmission = getMonthlyEffortSubmissionState(
    db,
    member.id,
    currentMonth,
  );
  const returnedMonths = listReturnedMonths(db, member.id);
  const base: DashboardData = {
    isAdmin,
    today,
    currentMonth,
    timeZone,
    todayInput: {
      hasEntry: todayLog !== undefined,
      totalWorkingHours: todayLog?.totalWorkingHours ?? 0,
      allocatedHours: todayLog ? getAllocatedHours(db, todayLog.id) : 0,
    },
    monthlySummary: {
      capacityHours: capacity?.capacityHours ?? null,
      plannedHours,
      actualHours,
      unallocatedHours: actualHours - plannedHours,
    },
    assignedProjects: assignedProjects.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
    })),
    incompleteAllocationsCount,
    closeStatus: closeState.status,
    monthlySubmission: {
      isRequired: submissionSummary.members.some(
        (entry) => entry.member.id === member.id,
      ),
      status: memberSubmission.status,
      submittedAt: memberSubmission.submittedAt,
    },
    returnedMonths,
    previousMonth: getPreviousMonth(
      db,
      member.id,
      isAdmin,
      currentMonth,
      returnedMonths.map(({ month }) => month),
    ),
    overdueBackup: null,
    teamSubmissionStatus: null,
    teamInputStatus: null,
    projectSummaries: null,
    overplannedMembers: null,
  };

  if (!isAdmin) {
    return base;
  }

  return {
    ...base,
    overdueBackup: getOverdueAutomaticBackup(db),
    ...getTeamData(db, today, timeZone, currentMonth, submissionSummary),
  };
}

function getPreviousMonth(
  db: KosuDatabase,
  memberId: string,
  isAdmin: boolean,
  currentMonth: string,
  returnedMonths: string[],
): DashboardData["previousMonth"] {
  const previous = getUnconfirmedPreviousMonth(db, currentMonth);
  if (!previous) return null;

  const isInReview = previous.effortStatus === "in_review";
  const isOwnSubmissionMissing =
    !isInReview &&
    // 差し戻しの案内と重ねて出さない。
    !returnedMonths.includes(previous.month) &&
    previous.summary.members.some(
      (entry) => entry.member.id === memberId && entry.status === "draft",
    );
  if (!isAdmin && !isOwnSubmissionMissing) return null;

  return {
    month: previous.month,
    isOwnSubmissionMissing,
    team: isAdmin
      ? { ...toTeamSubmissionStatus(previous.summary), isInReview }
      : null,
  };
}

function toTeamSubmissionStatus(
  summary: ReturnType<typeof getMonthlyEffortSubmissionSummary>,
): TeamSubmissionStatus {
  return {
    required: summary.requiredCount,
    submitted: summary.submittedCount,
    drafts: summary.members
      .filter((entry) => entry.status === "draft")
      .map((entry) => ({
        memberId: entry.member.id,
        displayName: entry.member.displayName,
        href: `/work-logs/month?month=${summary.month}&memberId=${entry.member.id}`,
      })),
  };
}

function getTeamData(
  db: KosuDatabase,
  today: string,
  timeZone: string,
  currentMonth: string,
  submissionSummary: ReturnType<typeof getMonthlyEffortSubmissionSummary>,
) {
  const activeMembers = listMembers(db).filter((m) => m.isActive);

  const todayEntries = activeMembers
    .map((member) => ({
      member,
      log: findDailyWorkLogByMemberAndDate(db, member.id, today),
    }))
    .filter(
      ({ log, member }) => log || getEffortStartDate(member, timeZone) <= today,
    );
  const membersWithoutEntry = todayEntries.filter(({ log }) => !log);

  const monthLogIds = new Set(
    listDailyWorkLogsByMonth(db, currentMonth).map((log) => log.id),
  );
  const projectSummaries = listActiveProjects(db).map((project) => ({
    id: project.id,
    name: project.name,
    code: project.code,
    projectType: project.projectType,
    plannedHours: sumHours(
      listMonthlyPlansByProject(db, project.id).filter(
        (plan) => plan.month === currentMonth,
      ),
      "plannedHours",
    ),
    actualHours: sumHours(
      listAllocationsByProject(db, project.id).filter((allocation) =>
        monthLogIds.has(allocation.dailyWorkLogId),
      ),
      "allocatedHours",
    ),
  }));

  const overplannedMembers = activeMembers
    .map((m) => {
      const cap = findCapacityByMemberAndMonth(db, m.id, currentMonth);
      const planned = sumHours(
        listMonthlyPlansByMemberAndMonth(db, m.id, currentMonth),
        "plannedHours",
      );
      return {
        memberId: m.id,
        displayName: m.displayName,
        capacityHours: cap?.capacityHours ?? 0,
        plannedHours: planned,
        overplannedHours:
          cap && planned > cap.capacityHours ? planned - cap.capacityHours : 0,
      };
    })
    .filter((m) => m.overplannedHours > 0);

  return {
    teamSubmissionStatus: toTeamSubmissionStatus(submissionSummary),
    teamInputStatus: {
      total: todayEntries.length,
      withEntry: todayEntries.length - membersWithoutEntry.length,
      withIncompleteAllocation: todayEntries.filter(
        ({ log }) =>
          log && log.totalWorkingHours !== getAllocatedHours(db, log.id),
      ).length,
      missing: isWeekendDate(today)
        ? []
        : membersWithoutEntry.map(({ member }) => ({
            memberId: member.id,
            displayName: member.displayName,
            href: `/work-logs/${today}?memberId=${member.id}`,
          })),
    },
    projectSummaries,
    overplannedMembers,
  };
}

function getAllocatedHours(db: KosuDatabase, dailyWorkLogId: string) {
  return sumHours(
    listAllocationsByWorkLog(db, dailyWorkLogId),
    "allocatedHours",
  );
}

function sumHours<K extends string>(rows: Record<K, number>[], key: K) {
  return rows.reduce((sum, row) => sum + row[key], 0);
}
