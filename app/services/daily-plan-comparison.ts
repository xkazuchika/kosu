import type { KosuDatabase } from "~/db/client";
import { listDailyAllocationPlansByMemberAndMonth } from "~/db/repositories/daily-allocation-plans";
import { listDailyWorkLogsByMemberAndMonth } from "~/db/repositories/daily-work-logs";
import { listEffortReportRows } from "~/db/repositories/effort-allocations";
import { findProjectById } from "~/db/repositories/projects";
import { listMonthDates } from "~/lib/time";

type DailyPlan = { planDate: string; projectId: string; plannedHours: number };
type DailyActual = {
  workDate: string;
  projectId: string;
  allocatedHours: number;
};
type DailyWorkLog = { workDate: string; totalWorkingHours: number };

export type DailyPlanComparisonInput = {
  month: string;
  /** ワークスペースのタイムゾーンでの今日（YYYY-MM-DD）。 */
  today: string;
  plans: DailyPlan[];
  actuals: DailyActual[];
  workLogs: DailyWorkLog[];
};

function groupByDate<T>(items: T[], getDate: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const date = getDate(item);
    const group = groups.get(date);
    if (group) group.push(item);
    else groups.set(date, [item]);
  }
  return groups;
}

function compareProjects(plans: DailyPlan[], actuals: DailyActual[]) {
  const projects = new Map<
    string,
    { projectId: string; plannedHours: number; actualHours: number }
  >();
  const entryFor = (projectId: string) => {
    const entry = projects.get(projectId) ?? {
      projectId,
      plannedHours: 0,
      actualHours: 0,
    };
    projects.set(projectId, entry);
    return entry;
  };

  for (const plan of plans) {
    entryFor(plan.projectId).plannedHours += plan.plannedHours;
  }
  for (const actual of actuals) {
    entryFor(actual.projectId).actualHours += actual.allocatedHours;
  }

  return [...projects.values()].map((entry) => ({
    ...entry,
    variance: entry.actualHours - entry.plannedHours,
  }));
}

/**
 * 1人1か月分の日別予定と実績を1日ずつ比べる。
 *
 * 比べるのは「今日より前」か「案件別の実績がある」日だけ。それ以外の予定は
 * これからの予定として分け、まだ来ていない日を不足と数えない。
 */
export function compareDailyPlans(input: DailyPlanComparisonInput) {
  const plansByDate = groupByDate(input.plans, (plan) => plan.planDate);
  const actualsByDate = groupByDate(input.actuals, (item) => item.workDate);
  const workingHoursByDate = new Map(
    input.workLogs.map((log) => [log.workDate, log.totalWorkingHours]),
  );

  const summary = {
    plannedHours: 0,
    actualHours: 0,
    variance: 0,
    upcomingPlannedHours: 0,
    missingActualDays: 0,
    unplannedDays: 0,
  };

  const rows = listMonthDates(input.month).map((date) => {
    const plans = plansByDate.get(date) ?? [];
    const actuals = actualsByDate.get(date) ?? [];
    const workingHours = workingHoursByDate.get(date);
    const plannedHours = plans.reduce(
      (sum, item) => sum + item.plannedHours,
      0,
    );
    const actualHours = actuals.reduce(
      (sum, item) => sum + item.allocatedHours,
      0,
    );
    const isCompared = date < input.today || actuals.length > 0;
    const isMissingActual =
      isCompared && plans.length > 0 && workingHours === undefined;
    const isUnplanned = isCompared && actuals.length > 0 && plans.length === 0;

    if (isCompared) {
      summary.plannedHours += plannedHours;
      summary.actualHours += actualHours;
      summary.variance += actualHours - plannedHours;
    } else {
      summary.upcomingPlannedHours += plannedHours;
    }
    if (isMissingActual) summary.missingActualDays += 1;
    if (isUnplanned) summary.unplannedDays += 1;

    return {
      date,
      plannedHours,
      actualHours,
      variance: actualHours - plannedHours,
      isCompared,
      isUpcoming: !isCompared && plans.length > 0,
      isMissingActual,
      isUnplanned,
      /** 総稼働から案件別実績の合計を引いた値。正なら未配賦、負なら配賦超過。 */
      unallocatedHours:
        workingHours === undefined ? 0 : workingHours - actualHours,
      projects: compareProjects(plans, actuals),
    };
  });

  return { hasDailyPlans: input.plans.length > 0, rows, summary };
}

/** 保存済みのデータから比較を作る。単価などの金額は返さない。 */
export function getDailyPlanComparison(
  db: KosuDatabase,
  input: { memberId: string; month: string; today: string },
) {
  const { memberId, month, today } = input;
  const comparison = compareDailyPlans({
    month,
    today,
    plans: listDailyAllocationPlansByMemberAndMonth(db, memberId, month),
    actuals: listEffortReportRows(db, { memberId, month }),
    workLogs: listDailyWorkLogsByMemberAndMonth(db, memberId, month),
  });

  const projectIds = new Set(
    comparison.rows.flatMap((row) => row.projects.map((p) => p.projectId)),
  );
  const projects = new Map(
    [...projectIds].map((id) => [id, findProjectById(db, id)]),
  );
  const codeOf = (projectId: string) => projects.get(projectId)?.code ?? "";

  return {
    ...comparison,
    rows: comparison.rows.map((row) => ({
      ...row,
      projects: [...row.projects]
        .sort((a, b) => codeOf(a.projectId).localeCompare(codeOf(b.projectId)))
        .map((entry) => {
          const project = projects.get(entry.projectId);
          return {
            ...entry,
            projectName: project?.name ?? entry.projectId,
            projectIsArchived: project?.isArchived ?? false,
          };
        }),
    })),
  };
}
