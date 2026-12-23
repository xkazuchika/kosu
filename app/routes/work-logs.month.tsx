import {
  Form,
  Link,
  redirect,
  useActionData,
  useLoaderData,
} from "react-router";

import {
  MonthlyCloseReadOnlyNotice,
  MonthlyCloseStatusBadge,
} from "~/components/monthly-close-status";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, Input, Select } from "~/components/ui/form";
import { StatusMessage } from "~/components/ui/status-message";
import { createDatabaseConnection } from "~/db/client";
import {
  createDailyWorkLog,
  deleteDailyWorkLog,
  findDailyWorkLogByMemberAndDate,
  listDailyWorkLogsByMemberAndMonth,
  updateDailyWorkLog,
} from "~/db/repositories/daily-work-logs";
import { listAllocationsByWorkLog } from "~/db/repositories/effort-allocations";
import {
  findMemberById,
  listMembers,
  withoutMemberFinancials,
} from "~/db/repositories/members";
import {
  formatSignedHours,
  formatStoredTimestamp,
  getMonthTiming,
  getWeekdayLabel,
  isSaturdayDate,
  isSundayDate,
  isValidCalendarDate,
  isValidDailyHours,
  isWeekendDate,
  listMonthDates,
  resolveMonth,
} from "~/lib/time";
import { requireAuth, resolveTargetMember } from "~/services/auth";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import {
  getMonthlyEffortSubmissionState,
  invalidateMonthlyEffortSubmission,
  listMissingWeekdays,
  listUnbalancedMonthlyWorkDates,
  MonthlyEffortSubmissionError,
  returnMonthlyEffort,
  submitMonthlyEffort,
} from "~/services/monthly-effort-submission";
import { listRequiredMonthlyEffortMembers } from "~/services/monthly-effort-requirements";
import { runInUnlockedMonthTransaction } from "~/services/period-lock";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

export const loader = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    const currentMember = requireAuth(db, request);

    const url = new URL(request.url);
    const { currentMonth, timeZone, today } = getWorkspaceCalendarContext(db);
    const month = resolveMonth(url.searchParams.get("month"), currentMonth);
    const requestedMemberId = url.searchParams.get("memberId");
    const isAdmin = currentMember.role === "admin";
    const targetMember = resolveTargetMember(
      db,
      currentMember,
      requestedMemberId,
    );
    const targetMemberId = targetMember.id;

    const logs = listDailyWorkLogsByMemberAndMonth(db, targetMemberId, month);
    const logsByDate = new Map(logs.map((log) => [log.workDate, log]));
    const memberQuery =
      isAdmin && targetMemberId !== currentMember.id
        ? `&memberId=${targetMemberId}`
        : "";
    const closeState = getMonthlyPeriodState(db, month);
    const isLocked = closeState.isProtected;
    const submissionState = getMonthlyEffortSubmissionState(
      db,
      targetMemberId,
      month,
    );
    const requiredMemberIds = new Set(
      listRequiredMonthlyEffortMembers(db, month).map((member) => member.id),
    );
    const submittedBy = submissionState.submittedByMemberId
      ? findMemberById(db, submissionState.submittedByMemberId)
      : undefined;
    const invalidatedBy = submissionState.invalidatedByMemberId
      ? findMemberById(db, submissionState.invalidatedByMemberId)
      : undefined;
    const rows = listMonthDates(month).map((workDate) => {
      const log = logsByDate.get(workDate);
      const allocations = log ? listAllocationsByWorkLog(db, log.id) : [];
      const totalWorkingHours = log?.totalWorkingHours ?? 0;
      const allocatedTotal = allocations.reduce(
        (sum, allocation) => sum + allocation.allocatedHours,
        0,
      );
      const variance = totalWorkingHours - allocatedTotal;
      const status = getStatus({
        allocatedTotal,
        isLocked,
        hasLog: Boolean(log),
        totalWorkingHours,
        variance,
      });

      return {
        isSaturday: isSaturdayDate(workDate),
        isSunday: isSundayDate(workDate),
        isWeekend: isWeekendDate(workDate),
        workDate,
        weekday: getWeekdayLabel(workDate),
        totalWorkingHours,
        allocatedTotal,
        variance,
        status,
        dailyDetailUrl: `/work-logs/${workDate}${memberQuery ? `?${memberQuery.slice(1)}` : ""}`,
      };
    });

    return {
      currentMemberId: currentMember.id,
      isAdmin,
      isLocked,
      closeStatus: closeState.status,
      members: isAdmin ? listMembers(db).map(withoutMemberFinancials) : [],
      month,
      rows,
      submission: {
        ...submissionState,
        invalidatedByName: invalidatedBy?.displayName ?? null,
        isFutureMonth: getMonthTiming(month, today) === "future",
        isRequired: requiredMemberIds.has(targetMemberId),
        missingWeekdays:
          !isLocked &&
          submissionState.status === "draft" &&
          requiredMemberIds.has(targetMemberId)
            ? listMissingWeekdays(db, targetMember, month)
            : [],
        submittedByName: submittedBy?.displayName ?? null,
        unbalancedDates: listUnbalancedMonthlyWorkDates(
          db,
          targetMemberId,
          month,
        ),
      },
      targetMember: withoutMemberFinancials(targetMember),
      timeZone,
    };
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    const currentMember = requireAuth(db, request);

    const url = new URL(request.url);
    const { currentMonth } = getWorkspaceCalendarContext(db);
    const month = resolveMonth(url.searchParams.get("month"), currentMonth);
    const requestedMemberId = url.searchParams.get("memberId");
    const isAdmin = currentMember.role === "admin";
    const targetMember = resolveTargetMember(
      db,
      currentMember,
      requestedMemberId,
    );
    const targetMemberId = targetMember.id;

    const formData = await request.formData();
    const intent = String(formData.get("intent") ?? "saveTotals");

    if (intent === "submitMonth" || intent === "returnMonth") {
      const target = {
        memberId: targetMemberId,
        month,
        actorMemberId: currentMember.id,
      };
      try {
        if (intent === "submitMonth") {
          submitMonthlyEffort(db, target);
        } else {
          returnMonthlyEffort(db, {
            ...target,
            reason: String(formData.get("reason") ?? ""),
          });
        }
      } catch (error) {
        if (error instanceof MonthlyEffortSubmissionError) {
          return {
            error: error.message,
            unbalancedDates: error.unbalancedDates,
          };
        }
        throw error;
      }

      const memberQuery =
        isAdmin && targetMemberId !== currentMember.id
          ? `&memberId=${targetMemberId}`
          : "";
      return redirect(`/work-logs/month?month=${month}${memberQuery}`);
    }

    const dates = formData.getAll("date").map(String);
    const hourValues = formData.getAll("totalWorkingHours").map(String);

    type EntryOperation =
      | { kind: "upsert"; workDate: string; totalWorkingHours: number }
      | { kind: "clear"; workDate: string };

    const operations: EntryOperation[] = [];

    for (let index = 0; index < dates.length; index += 1) {
      const workDate = dates[index];
      const rawHours = hourValues[index]?.trim() ?? "";

      if (!rawHours) {
        continue;
      }

      if (!isValidCalendarDate(workDate) || !workDate.startsWith(`${month}-`)) {
        return { error: "対象月の日付だけ入力できます。" };
      }

      const totalWorkingHours = Number(rawHours);
      const isZero = totalWorkingHours === 0;

      if (!isZero && !isValidDailyHours(totalWorkingHours)) {
        return {
          error: "総稼働時間は 0.25h 単位の正の値で、24h 以下にしてください。",
        };
      }

      if (isZero) {
        operations.push({ kind: "clear", workDate });
      } else {
        operations.push({ kind: "upsert", workDate, totalWorkingHours });
      }
    }

    const existingLogs = new Map(
      operations
        .filter((operation) => operation.kind === "clear")
        .map((operation) => [
          operation.workDate,
          findDailyWorkLogByMemberAndDate(
            db,
            targetMemberId,
            operation.workDate,
          ),
        ]),
    );

    for (const operation of operations) {
      if (operation.kind !== "clear") {
        continue;
      }

      const existing = existingLogs.get(operation.workDate);

      if (!existing) {
        continue;
      }

      const allocations = listAllocationsByWorkLog(db, existing.id);

      if (allocations.length > 0) {
        return {
          error: `${operation.workDate} は案件別実績工数があるため 0h にできません。先に案件別実績工数を削除してください。`,
        };
      }
    }

    const clearedAt = new Date().toISOString();

    runInUnlockedMonthTransaction(db, month, (tx) => {
      let didWrite = false;

      for (const operation of operations) {
        if (operation.kind === "clear") {
          const existing = existingLogs.get(operation.workDate);

          if (existing) {
            deleteDailyWorkLog(tx, existing.id, clearedAt);
            didWrite = true;
          }
          continue;
        }

        const existing = findDailyWorkLogByMemberAndDate(
          tx,
          targetMemberId,
          operation.workDate,
        );

        if (existing) {
          updateDailyWorkLog(tx, existing.id, {
            totalWorkingHours: operation.totalWorkingHours,
          });
        } else {
          createDailyWorkLog(tx, {
            memberId: targetMemberId,
            workDate: operation.workDate,
            totalWorkingHours: operation.totalWorkingHours,
          });
        }
        didWrite = true;
      }

      if (didWrite) {
        invalidateMonthlyEffortSubmission(tx, {
          memberId: targetMemberId,
          month,
          actorMemberId: currentMember.id,
          occurredAt: clearedAt,
        });
      }
    });

    const memberQuery =
      isAdmin && targetMemberId !== currentMember.id
        ? `&memberId=${targetMemberId}`
        : "";
    return redirect(`/work-logs/month?month=${month}${memberQuery}`);
  } finally {
    sqlite.close();
  }
};

export const meta = () => [{ title: "月別総稼働時間入力 | kosu" }];

export default function WorkLogMonth() {
  const {
    closeStatus,
    currentMemberId,
    isAdmin,
    isLocked,
    members,
    month,
    rows,
    submission,
    targetMember,
    timeZone,
  } = useLoaderData<typeof loader>();
  const actionData = useActionData() as
    { error?: string; unbalancedDates?: string[] } | undefined;
  const memberQuery =
    isAdmin && targetMember.id !== currentMemberId
      ? `&memberId=${targetMember.id}`
      : "";
  const readOnly = isLocked;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            月別総稼働時間入力
          </h1>
          <p className="text-sm text-slate-600">
            {targetMember.displayName} · {month} ·
            日別の総稼働時間をまとめて入力します。案件別実績工数は日別詳細で編集します。
          </p>
        </div>
        <MonthlyCloseStatusBadge status={closeStatus} />
      </div>

      <MonthlyCloseReadOnlyNotice month={month} status={closeStatus} />

      {actionData?.error ? (
        <StatusMessage tone="danger">{actionData.error}</StatusMessage>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>対象</CardTitle>
        </CardHeader>
        <CardContent>
          <Form
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
            method="get"
          >
            {isAdmin ? (
              <Field label="対象メンバー">
                <Select defaultValue={targetMember.id} name="memberId">
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.displayName}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
            <Field label="月">
              <Input defaultValue={month} name="month" type="month" />
            </Field>
            <Button type="submit" variant="primary">
              表示
            </Button>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>月次工数提出</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2 text-sm text-slate-700">
              <p>
                状態:{" "}
                {submission.status === "submitted" ? (
                  <Badge tone="success">提出済み</Badge>
                ) : (
                  <Badge tone="warning">下書き</Badge>
                )}
              </p>
              {!submission.isRequired ? (
                <p>このメンバーは対象月の提出対象ではありません。</p>
              ) : null}
              {submission.submittedAt ? (
                <p>
                  提出:{" "}
                  {formatStoredTimestamp(submission.submittedAt, timeZone)} ·{" "}
                  {submission.submittedByName ??
                    (submission.isLegacyMigration
                      ? "移行時のシステム登録"
                      : "不明")}
                </p>
              ) : null}
              {submission.invalidatedAt ? (
                <p>
                  {submission.returnReason
                    ? "管理者の差し戻し"
                    : "実績の変更で下書きに戻った日時"}
                  : {formatStoredTimestamp(submission.invalidatedAt, timeZone)}{" "}
                  · {submission.invalidatedByName ?? "不明"}
                </p>
              ) : null}
              {submission.returnReason ? (
                <p
                  className={
                    submission.status === "draft"
                      ? "font-medium text-amber-800"
                      : undefined
                  }
                >
                  差し戻しの理由: {submission.returnReason}
                </p>
              ) : null}
              {submission.unbalancedDates.length > 0 ? (
                <div>
                  <p className="font-medium text-amber-800">
                    勤務時間と配賦時間が一致しない日があります。
                  </p>
                  <WorkDateLinks
                    dates={submission.unbalancedDates}
                    memberQuery={memberQuery}
                  />
                </div>
              ) : null}
              {submission.missingWeekdays.length > 0 ? (
                <div>
                  <p className="font-medium text-amber-800">
                    平日の未入力が {submission.missingWeekdays.length}{" "}
                    日あります。休みの日なら、このまま提出できます。
                  </p>
                  <WorkDateLinks
                    dates={submission.missingWeekdays}
                    memberQuery={memberQuery}
                  />
                </div>
              ) : null}
              {submission.isFutureMonth ? (
                <p>まだ始まっていない月のため、提出できません。</p>
              ) : null}
              {actionData?.unbalancedDates?.length ? (
                <p className="text-amber-800">
                  修正対象: {actionData.unbalancedDates.join("、")}
                </p>
              ) : null}
            </div>
            <Form
              action={`/work-logs/month?month=${month}${memberQuery}`}
              method="post"
            >
              <input name="intent" type="hidden" value="submitMonth" />
              <Button
                disabled={
                  isLocked ||
                  submission.isFutureMonth ||
                  !submission.isRequired ||
                  submission.status === "submitted" ||
                  submission.unbalancedDates.length > 0
                }
                type="submit"
                variant="primary"
              >
                この月の工数を提出
              </Button>
            </Form>
          </div>
          {isAdmin && !isLocked && submission.status === "submitted" ? (
            <Form
              action={`/work-logs/month?month=${month}${memberQuery}`}
              className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-end"
              method="post"
            >
              <input name="intent" type="hidden" value="returnMonth" />
              <div className="min-w-0 flex-1">
                <Field label="差し戻しの理由（本人に表示されます）">
                  <Input name="reason" required />
                </Field>
              </div>
              <Button type="submit" variant="outline">
                差し戻す
              </Button>
            </Form>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>日別の総稼働時間</CardTitle>
          <p className="mt-1 text-sm text-slate-600">
            空欄は変更なし。0
            を入力するとその日の総稼働を削除します（案件別実績工数がある日は削除できません）。
          </p>
        </CardHeader>
        <CardContent>
          <Form
            method="post"
            action={`/work-logs/month?month=${month}${memberQuery}`}
          >
            <input name="intent" type="hidden" value="saveTotals" />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 text-left text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">日付</th>
                    <th className="py-2 pr-4">曜日</th>
                    <th className="py-2 pr-4 text-right">総稼働</th>
                    <th className="py-2 pr-4 text-right">案件別実績工数</th>
                    <th className="py-2 pr-4 text-right">差分</th>
                    <th className="py-2 pr-4">状態</th>
                    <th className="py-2">案件別実績工数</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      className={`border-b border-slate-100 ${row.isSunday ? "bg-rose-50/45" : row.isSaturday ? "bg-indigo-50/35" : ""}`}
                      key={row.workDate}
                    >
                      <td className="py-2 pr-4 font-medium">
                        <input name="date" type="hidden" value={row.workDate} />
                        {row.workDate.slice(5)}
                      </td>
                      <td
                        className={`py-2 pr-4 ${row.isSunday ? "font-medium text-rose-700" : row.isSaturday ? "font-medium text-indigo-700" : "text-slate-600"}`}
                      >
                        {row.weekday}
                      </td>
                      <td className="py-2 pr-4 text-right">
                        <div className="ml-auto w-24">
                          <Input
                            className="text-right"
                            defaultValue={row.totalWorkingHours || ""}
                            disabled={readOnly}
                            name="totalWorkingHours"
                            step="0.25"
                            type="number"
                          />
                        </div>
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {row.allocatedTotal}h
                      </td>
                      <td
                        className={`py-2 pr-4 text-right ${row.variance === 0 ? "text-slate-700" : "text-amber-700"}`}
                      >
                        {formatSignedHours(row.variance)}
                      </td>
                      <td className="py-2 pr-4">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="py-2">
                        <Link
                          className="text-sky-700 hover:underline"
                          to={row.dailyDetailUrl}
                        >
                          入力
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex justify-end">
              <Button disabled={readOnly} type="submit" variant="primary">
                総稼働時間を保存
              </Button>
            </div>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}

function WorkDateLinks({
  dates,
  memberQuery,
}: {
  dates: string[];
  memberQuery: string;
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {dates.map((workDate) => (
        <Link
          className="text-sky-700 hover:underline"
          key={workDate}
          to={`/work-logs/${workDate}${memberQuery ? `?${memberQuery.slice(1)}` : ""}`}
        >
          {workDate}
        </Link>
      ))}
    </div>
  );
}

function getStatus(input: {
  allocatedTotal: number;
  hasLog: boolean;
  isLocked: boolean;
  totalWorkingHours: number;
  variance: number;
}) {
  if (input.isLocked) return "locked";
  if (!input.hasLog) return "missing";
  if (input.variance === 0) return "complete";
  if (input.variance < 0) return "overallocated";
  if (input.allocatedTotal === 0 && input.totalWorkingHours > 0)
    return "unallocated";
  return "incomplete";
}

function StatusBadge({ status }: { status: string }) {
  if (status === "locked") return <Badge tone="danger">ロック中</Badge>;
  if (status === "missing") return <Badge tone="neutral">未入力</Badge>;
  if (status === "complete") return <Badge tone="success">完了</Badge>;
  if (status === "overallocated") return <Badge tone="warning">超過</Badge>;
  if (status === "unallocated") return <Badge tone="warning">未割当</Badge>;
  return <Badge tone="warning">差分あり</Badge>;
}
