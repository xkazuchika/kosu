import type { KosuDatabase } from "~/db/client";
import { findMemberById, listMembers } from "~/db/repositories/members";
import { listMonthlyCostCloses } from "~/db/repositories/monthly-cost-closes";
import {
  listMemberIdsWithMonthlyRecords,
  listMonthlyEffortSubmissionsByMonth,
} from "~/db/repositories/monthly-effort-submissions";
import { getCalendarDate, parseStoredTimestamp } from "~/lib/time";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

/** 工数の入力と提出を始める日。利用開始日の指定がなければ、登録した日を使う。 */
export function getEffortStartDate(
  member: { createdAt: string; startDate: string | null },
  timeZone: string,
) {
  return (
    member.startDate ??
    getCalendarDate(parseStoredTimestamp(member.createdAt), timeZone)
  );
}

/** 提出が必要なメンバー。利用を始めている有効なメンバーと、その月の記録があるメンバー。 */
export function listRequiredMonthlyEffortMembers(
  db: KosuDatabase,
  month: string,
) {
  const { timeZone } = getWorkspaceCalendarContext(db);
  const idsWithRecords = new Set(listMemberIdsWithMonthlyRecords(db, month));
  return listMembers(db).filter(
    (member) =>
      idsWithRecords.has(member.id) ||
      (member.isActive &&
        getEffortStartDate(member, timeZone).slice(0, 7) <= month),
  );
}

export function listMissingMonthlyEffortMemberIds(
  db: KosuDatabase,
  month: string,
) {
  const submittedIds = new Set(
    listMonthlyEffortSubmissionsByMonth(db, month)
      .filter((submission) => submission.status === "submitted")
      .map((submission) => submission.memberId),
  );
  return listRequiredMonthlyEffortMembers(db, month)
    .map((member) => member.id)
    .filter((memberId) => !submittedIds.has(memberId));
}

/**
 * 利用開始日を前へ動かしたとき、新しく提出対象になってしまう締め済みの月。
 * 締めた月は提出できず、対象者だけが増えると未提出のまま残るため、保存前に確かめる。
 */
export function findProtectedMonthAddedByStartDate(
  db: KosuDatabase,
  input: { memberId?: string; startDate: string | null },
) {
  const { currentMonth, timeZone } = getWorkspaceCalendarContext(db);
  const member = input.memberId
    ? findMemberById(db, input.memberId)
    : undefined;
  const currentStartMonth = member
    ? getEffortStartDate(member, timeZone).slice(0, 7)
    : currentMonth;
  const nextStartMonth = (
    input.startDate ??
    (member
      ? getEffortStartDate({ ...member, startDate: null }, timeZone)
      : currentMonth)
  ).slice(0, 7);

  return listMonthlyCostCloses(db)
    .filter(
      (close) =>
        (close.effortStatus !== "open" || close.status !== "open") &&
        close.month >= nextStartMonth &&
        close.month < currentStartMonth,
    )
    .map((close) => close.month)
    .filter(
      (month) =>
        !input.memberId ||
        !listMemberIdsWithMonthlyRecords(db, month).includes(input.memberId),
    )
    .sort()[0];
}
