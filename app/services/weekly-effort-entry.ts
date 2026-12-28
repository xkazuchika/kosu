import type { KosuDatabase } from "~/db/client";
import {
  findDailyWorkLogByMemberAndDate,
  listDailyWorkLogsByMember,
} from "~/db/repositories/daily-work-logs";
import { listAllocationsByWorkLog } from "~/db/repositories/effort-allocations";
import { createId } from "~/lib/id";
import { addCalendarDays, listWeekDates } from "~/lib/time";
import {
  DailyEffortEntryError,
  applyValidatedDailyEffortEntry,
  type DailyEffortEntryInput,
  isReusableAllocation,
  validateDailyEffortEntry,
} from "~/services/daily-effort-entry";
import { requireUnlockedMonth } from "~/services/period-lock";
import { invalidateMonthlyEffortSubmission } from "~/services/monthly-effort-submission";

export type WeeklyEffortDraftRow = {
  key: string;
  projectId: string;
  taskId: string;
  note: string;
  allocationIds: Record<string, string>;
  hours: Record<string, string>;
};

export type WeeklyEffortDraft = {
  weekDate: string;
  dates: string[];
  totalWorkingHours: Record<string, string>;
  rows: WeeklyEffortDraftRow[];
};

export function getWeeklyEffortDraft(
  db: KosuDatabase,
  memberId: string,
  selectedDate: string,
): WeeklyEffortDraft {
  const dates = listWeekDates(selectedDate);
  if (dates.length !== 7)
    throw new DailyEffortEntryError("週の基準日が不正です。");

  const totalWorkingHours: Record<string, string> = {};
  const rowsBySignature = new Map<string, WeeklyEffortDraftRow[]>();

  for (const date of dates) {
    const log = findDailyWorkLogByMemberAndDate(db, memberId, date);
    totalWorkingHours[date] = log ? String(log.totalWorkingHours) : "";
    if (!log) continue;

    const occurrence = new Map<string, number>();
    for (const allocation of listAllocationsByWorkLog(db, log.id)) {
      const signature = JSON.stringify([
        allocation.projectId,
        allocation.taskId ?? "",
        allocation.note ?? "",
      ]);
      const index = occurrence.get(signature) ?? 0;
      occurrence.set(signature, index + 1);
      const signatureRows = rowsBySignature.get(signature) ?? [];
      let row = signatureRows[index];
      if (!row) {
        row = {
          key: `${signature}-${index}`,
          projectId: allocation.projectId,
          taskId: allocation.taskId ?? "",
          note: allocation.note ?? "",
          allocationIds: {},
          hours: {},
        };
        signatureRows[index] = row;
        rowsBySignature.set(signature, signatureRows);
      }
      row.allocationIds[date] = allocation.id;
      row.hours[date] = String(allocation.allocatedHours);
    }
  }

  return {
    weekDate: dates[0],
    dates,
    totalWorkingHours,
    rows: [...rowsBySignature.values()].flat(),
  };
}

/**
 * 入力中の週に、直近の使える週の実績を下書きとして加える。保存はしない。
 * 時間を入れるのは今日までの日のうち、フォームにも DB にも実績時間がない日だけ。
 * DB も見るのは、画面を開いた後に別の画面で保存された実績を、下書きの保存で消さないため。
 */
export function addEarlierWeekToDraft(
  db: KosuDatabase,
  memberId: string,
  draft: WeeklyEffortDraft,
  today: string,
) {
  const dates = requireWeekDates(draft);
  for (const month of new Set(dates.map((date) => date.slice(0, 7)))) {
    requireUnlockedMonth(db, month);
  }

  const openDates = new Set(
    dates.filter((date) => {
      if (date > today || draft.rows.some((row) => row.hours[date]?.trim()))
        return false;
      const log = findDailyWorkLogByMemberAndDate(db, memberId, date);
      return !log || listAllocationsByWorkLog(db, log.id).length === 0;
    }),
  );
  if (openDates.size === 0) {
    throw new DailyEffortEntryError(
      "下書きを入れられる日がありません。これからの日と、実績時間が入っている日には入れません。",
    );
  }

  const source = findReusableWeek(db, memberId, dates[0]);
  if (!source) {
    throw new DailyEffortEntryError(
      "以前の週に、下書きに使える実績がありません。",
    );
  }

  const totalWorkingHours = { ...draft.totalWorkingHours };
  const rows = draft.rows
    .filter((row) => row.projectId || row.note)
    .map((row) => ({ ...row, hours: { ...row.hours } }));
  const filledDates = new Set<string>();

  source.days.forEach((day, index) => {
    const date = dates[index];
    for (const allocation of day.allocations) {
      const taskId = allocation.taskId ?? "";
      // 備考のある行に足すと、その備考が別の日の実績にも付いてしまう。
      let row = rows.find(
        (item) =>
          item.projectId === allocation.projectId &&
          item.taskId === taskId &&
          !item.note.trim(),
      );
      if (!row) {
        row = {
          key: createId(),
          projectId: allocation.projectId,
          taskId,
          note: "",
          allocationIds: {},
          hours: {},
        };
        rows.push(row);
      }
      if (!openDates.has(date)) continue;

      row.hours[date] = String(
        (Number(row.hours[date]) || 0) + allocation.allocatedHours,
      );
      totalWorkingHours[date] =
        totalWorkingHours[date]?.trim() || String(day.totalWorkingHours);
      filledDates.add(date);
    }
  });

  return {
    draft: { ...draft, totalWorkingHours, rows },
    sourceWeekDate: source.weekDate,
    filledDates: filledDates.size,
    hasOmittedActuals: source.hasOmittedActuals,
  };
}

/** 指定した日より前で、いま使える案件・タスクの実績がある最も近い週。 */
function findReusableWeek(
  db: KosuDatabase,
  memberId: string,
  beforeDate: string,
) {
  const latestLog = listDailyWorkLogsByMember(db, memberId)
    .reverse()
    .find(
      (log) =>
        log.workDate < beforeDate &&
        listAllocationsByWorkLog(db, log.id).some((allocation) =>
          isReusableAllocation(db, memberId, allocation),
        ),
    );
  if (!latestLog) return undefined;

  const dates = listWeekDates(latestLog.workDate);
  let hasOmittedActuals = false;
  const days = dates.map((date) => {
    const log = findDailyWorkLogByMemberAndDate(db, memberId, date);
    const saved = log ? listAllocationsByWorkLog(db, log.id) : [];
    const allocations = saved.filter((allocation) =>
      isReusableAllocation(db, memberId, allocation),
    );
    hasOmittedActuals ||= allocations.length < saved.length;
    return { totalWorkingHours: log?.totalWorkingHours ?? 0, allocations };
  });

  return { weekDate: dates[0], days, hasOmittedActuals };
}

function requireWeekDates(draft: WeeklyEffortDraft) {
  const dates = listWeekDates(draft.weekDate);
  if (
    dates.length !== 7 ||
    dates.some((date, index) => draft.dates[index] !== date)
  ) {
    throw new DailyEffortEntryError("週の対象日が不正です。");
  }
  return dates;
}

export function saveWeeklyEffortDraft(
  db: KosuDatabase,
  memberId: string,
  draft: WeeklyEffortDraft,
  actorMemberId = memberId,
) {
  const expectedDates = requireWeekDates(draft);

  const inputs: DailyEffortEntryInput[] = [];
  for (const date of expectedDates) {
    const totalRaw = draft.totalWorkingHours[date]?.trim() ?? "";
    const rows = draft.rows
      .filter((row) => (row.hours[date]?.trim() ?? "") !== "")
      .map((row) => ({
        allocationId: row.allocationIds[date] || undefined,
        projectId: row.projectId,
        taskId: row.taskId || undefined,
        allocatedHours: Number(row.hours[date]),
        note: row.note || undefined,
      }));
    if (!totalRaw && rows.length === 0) continue;
    if (!totalRaw)
      throw new DailyEffortEntryError(
        `${date}: 総稼働時間を入力してください。`,
      );

    try {
      requireUnlockedMonth(db, date.slice(0, 7));
      inputs.push({
        memberId,
        workDate: date,
        totalWorkingHours: Number(totalRaw),
        rows,
      });
    } catch (error) {
      if (error instanceof DailyEffortEntryError)
        throw new DailyEffortEntryError(`${date}: ${error.message}`);
      throw error;
    }
  }

  const occurredAt = new Date().toISOString();
  db.transaction((transaction) => {
    const tx = transaction as unknown as KosuDatabase;
    const entries = inputs.map((input) => {
      try {
        requireUnlockedMonth(tx, input.workDate.slice(0, 7));
        return validateDailyEffortEntry(tx, input);
      } catch (error) {
        if (error instanceof DailyEffortEntryError) {
          throw new DailyEffortEntryError(
            `${input.workDate}: ${error.message}`,
          );
        }
        throw error;
      }
    });
    for (const entry of entries) {
      applyValidatedDailyEffortEntry(tx, entry, occurredAt);
    }
    for (const month of new Set(
      entries.map((entry) => entry.workDate.slice(0, 7)),
    )) {
      invalidateMonthlyEffortSubmission(tx, {
        memberId,
        month,
        actorMemberId,
        occurredAt,
      });
    }
  });
  return {
    changedDates: inputs.length,
    nextWeekDate: addCalendarDays(expectedDates[0], 7),
  };
}
