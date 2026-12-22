import type { KosuDatabase } from "~/db/client";
import {
  createDailyWorkLog,
  findDailyWorkLogById,
  findDailyWorkLogByMemberAndDate,
  updateDailyWorkLog,
} from "~/db/repositories/daily-work-logs";
import {
  createEffortAllocation,
  deleteEffortAllocation,
  findAllocationById,
  listAllocationsByWorkLog,
} from "~/db/repositories/effort-allocations";
import { findMemberById } from "~/db/repositories/members";
import { findProjectById } from "~/db/repositories/projects";
import { addCalendarDays, isValidDailyHours } from "~/lib/time";
import { validateAllocationTarget } from "~/services/daily-effort-entry";
import { invalidateMonthlyEffortSubmission } from "~/services/monthly-effort-submission";
import { runInUnlockedMonthTransaction } from "~/services/period-lock";

type DailyEffortTarget = {
  actorMemberId: string;
  memberId: string;
  workDate: string;
};

type DailyEffortUpdateResult = { success?: string; error?: string };

/** 配賦には触れず、その日の総稼働時間だけを保存する。 */
export function saveTotalWorkingHours(
  db: KosuDatabase,
  {
    actorMemberId,
    memberId,
    totalWorkingHours,
    workDate,
  }: DailyEffortTarget & { totalWorkingHours: number },
) {
  const month = workDate.slice(0, 7);

  runInUnlockedMonthTransaction(db, month, (tx) => {
    const existing = findDailyWorkLogByMemberAndDate(tx, memberId, workDate);

    if (existing) {
      updateDailyWorkLog(tx, existing.id, { totalWorkingHours });
    } else {
      createDailyWorkLog(tx, { memberId, workDate, totalWorkingHours });
    }
    invalidateMonthlyEffortSubmission(tx, { memberId, month, actorMemberId });
  });
}

/** 指定したメンバーと日付の配賦を1件削除する。該当する配賦がなければ false を返す。 */
export function deleteDailyAllocation(
  db: KosuDatabase,
  {
    actorMemberId,
    allocationId,
    memberId,
    workDate,
  }: DailyEffortTarget & { allocationId: string },
) {
  const allocation = findAllocationById(db, allocationId);
  const workLog = allocation
    ? findDailyWorkLogById(db, allocation.dailyWorkLogId)
    : undefined;

  if (
    !allocation ||
    allocation.deletedAt ||
    !workLog ||
    workLog.deletedAt ||
    workLog.memberId !== memberId ||
    workLog.workDate !== workDate
  ) {
    return false;
  }

  const month = workDate.slice(0, 7);
  const occurredAt = new Date().toISOString();

  runInUnlockedMonthTransaction(db, month, (tx) => {
    deleteEffortAllocation(tx, allocationId, occurredAt);
    invalidateMonthlyEffortSubmission(tx, {
      memberId,
      month,
      actorMemberId,
      occurredAt,
    });
  });

  return true;
}

/** 前日の総稼働時間と配賦を、まだ配賦のない日へ複製する。使えない案件の行は飛ばす。 */
export function copyPreviousDayEffort(
  db: KosuDatabase,
  { actorMemberId, memberId, workDate }: DailyEffortTarget,
): DailyEffortUpdateResult {
  const previousDate = addCalendarDays(workDate, -1);
  const currentLog = findDailyWorkLogByMemberAndDate(db, memberId, workDate);

  if (currentLog && listAllocationsByWorkLog(db, currentLog.id).length > 0) {
    return {
      error: "既に実績工数が登録されているため、前日から複製できません。",
    };
  }

  const previousLog = findDailyWorkLogByMemberAndDate(
    db,
    memberId,
    previousDate,
  );
  const previousAllocations = previousLog
    ? listAllocationsByWorkLog(db, previousLog.id)
    : [];

  if (!previousLog || previousAllocations.length === 0) {
    return { error: "前日に複製する内容がありません。" };
  }

  const usable: typeof previousAllocations = [];
  const skippedNames = new Set<string>();

  for (const allocation of previousAllocations) {
    const error = validateAllocationTarget(
      db,
      memberId,
      allocation.projectId,
      allocation.taskId ?? undefined,
    );
    if (error) {
      skippedNames.add(findProjectById(db, allocation.projectId)?.name ?? "");
    } else {
      usable.push(allocation);
    }
  }
  skippedNames.delete("");

  if (usable.length === 0) {
    return { error: "前日の実績に複製できる案件がないため、複製できません。" };
  }

  if (
    !isValidDailyHours(previousLog.totalWorkingHours) ||
    usable.some(
      (allocation) => !isValidDailyHours(allocation.allocatedHours),
    ) ||
    usable.reduce((sum, allocation) => sum + allocation.allocatedHours, 0) > 24
  ) {
    return {
      error: "前日の実績が1日の24h上限を超えているため、複製できません。",
    };
  }

  const month = workDate.slice(0, 7);
  const hourlyCostRateSnapshot =
    findMemberById(db, memberId)?.hourlyCostRate ?? null;

  runInUnlockedMonthTransaction(db, month, (tx) => {
    const workLog =
      currentLog ??
      createDailyWorkLog(tx, {
        memberId,
        workDate,
        totalWorkingHours: previousLog.totalWorkingHours,
      });

    for (const allocation of usable) {
      createEffortAllocation(tx, {
        dailyWorkLogId: workLog.id,
        memberId,
        projectId: allocation.projectId,
        taskId: allocation.taskId ?? null,
        allocatedHours: allocation.allocatedHours,
        note: allocation.note ?? undefined,
        hourlyCostRateSnapshot,
      });
    }
    invalidateMonthlyEffortSubmission(tx, { memberId, month, actorMemberId });
  });

  const skippedSuffix =
    skippedNames.size > 0
      ? `（スキップ: ${[...skippedNames].join("、")}）`
      : "";

  return {
    success: `前日（${previousDate}）から ${usable.length} 件を複製しました。${skippedSuffix}`,
  };
}
