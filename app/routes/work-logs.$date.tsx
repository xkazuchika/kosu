import { Link, useLoaderData } from "react-router";
import type { Route } from "./+types/work-logs.$date";

import { DailyEntryEditor } from "~/components/daily-entry-editor";
import {
  MonthlyCloseReadOnlyNotice,
  MonthlyCloseStatusBadge,
} from "~/components/monthly-close-status";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { StatusMessage } from "~/components/ui/status-message";
import { createDatabaseConnection } from "~/db/client";
import { findDailyWorkLogByMemberAndDate } from "~/db/repositories/daily-work-logs";
import { listAllocationsByWorkLog } from "~/db/repositories/effort-allocations";
import { withoutMemberFinancials } from "~/db/repositories/members";
import { withoutProjectFinancials } from "~/db/repositories/projects";
import {
  readDailyEffortDraft,
  type DailyEffortFormDraft,
} from "~/lib/daily-effort-draft";
import { logRouteError } from "~/lib/log";
import {
  addCalendarDays,
  getWeekdayLabel,
  isSaturdayDate,
  isSundayDate,
  isValidCalendarDate,
  isValidDailyHours,
} from "~/lib/time";
import { requireAuth, resolveTargetMember } from "~/services/auth";
import {
  DailyEffortEntryError,
  getDailyEffortStartingPoint,
  saveDailyEffortEntry,
} from "~/services/daily-effort-entry";
import { getDailyEffortOptions } from "~/services/daily-effort-options";
import {
  copyPreviousDayEffort,
  deleteDailyAllocation,
  saveTotalWorkingHours,
} from "~/services/daily-effort-updates";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import { requireUnlockedMonth } from "~/services/period-lock";
import { getMemberProjectEffortContext } from "~/services/project-effort";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

export const loader = async ({
  request,
  params,
}: {
  request: Request;
  params: { date: string };
}) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    const url = new URL(request.url);
    const memberIdParam = url.searchParams.get("memberId");
    const currentMember = requireAuth(db, request);

    const isAdmin = currentMember.role === "admin";
    const { today } = getWorkspaceCalendarContext(db);
    const targetMember = resolveTargetMember(db, currentMember, memberIdParam);
    const targetMemberId = targetMember.id;

    const workDate = params.date;
    if (!isValidCalendarDate(workDate)) {
      throw new Response("Bad Request", { status: 400 });
    }
    const month = workDate.slice(0, 7);
    const workLog = findDailyWorkLogByMemberAndDate(
      db,
      targetMemberId,
      workDate,
    );
    const allocations = workLog ? listAllocationsByWorkLog(db, workLog.id) : [];
    const options = getDailyEffortOptions(db, {
      allocations,
      memberId: targetMemberId,
      workDate,
    });
    const assignedProjects = isAdmin
      ? options.projects
      : options.projects.map(withoutProjectFinancials);

    const closeState = getMonthlyPeriodState(db, month);
    const projectEffortContext = Object.fromEntries(
      getMemberProjectEffortContext(db, targetMemberId, month),
    );

    return {
      currentMemberId: currentMember.id,
      today,
      workDate,
      month,
      workLog,
      allocations,
      assignedProjects,
      activeTasks: options.tasks,
      referencedOnlyProjectIds: options.referencedOnlyProjectIds,
      isAdmin,
      targetMember: withoutMemberFinancials(targetMember),
      isLocked: closeState.isProtected,
      closeStatus: closeState.status,
      projectEffortContext,
    };
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    const url = new URL(request.url);
    const memberIdParam = url.searchParams.get("memberId");
    const currentMember = requireAuth(db, request);

    const targetMemberId = resolveTargetMember(
      db,
      currentMember,
      memberIdParam,
    ).id;

    const workDate = params.date;
    if (!isValidCalendarDate(workDate)) {
      throw new Response("Bad Request", { status: 400 });
    }
    const target = {
      actorMemberId: currentMember.id,
      memberId: targetMemberId,
      workDate,
    };
    const formData = await request.formData();
    const deleteAllocationId = String(
      formData.get("deleteAllocationId") ?? "",
    ).trim();
    const intent = String(formData.get("intent") ?? "").trim();

    if (deleteAllocationId) {
      if (
        !deleteDailyAllocation(db, {
          ...target,
          allocationId: deleteAllocationId,
        })
      ) {
        throw new Response("Not found", { status: 404 });
      }

      return { success: "実績工数を 1 件削除しました。" };
    }

    if (intent === "saveWorkLog") {
      const totalWorkingHours = Number(
        String(formData.get("totalWorkingHours") ?? "").trim(),
      );

      if (!isValidDailyHours(totalWorkingHours)) {
        return {
          error: "総稼働時間は 0.25h 単位の正の値で、24h 以下にしてください。",
        };
      }

      saveTotalWorkingHours(db, { ...target, totalWorkingHours });

      return { success: "総稼働時間を保存しました。" };
    }

    if (intent === "copyPrevious") {
      return copyPreviousDayEffort(db, target);
    }

    if (intent === "draftPlan" || intent === "draftRecent") {
      requireUnlockedMonth(db, workDate.slice(0, 7));
      try {
        const startingPoint = getDailyEffortStartingPoint(db, {
          memberId: targetMemberId,
          workDate,
          source: intent === "draftPlan" ? "daily-plan" : "recent-workday",
        });
        return {
          draft: {
            totalWorkingHours: String(startingPoint.totalWorkingHours),
            rows: startingPoint.rows.map((row) => ({
              allocationId: "",
              projectId: row.projectId,
              taskId: row.taskId ?? "",
              allocatedHours: String(row.allocatedHours),
              note: row.note ?? "",
            })),
          },
          success:
            startingPoint.source === "daily-plan"
              ? "この日の予定から未保存の下書きを作成しました。確認して保存してください。"
              : `${startingPoint.sourceDate} の実績から未保存の下書きを作成しました。確認して保存してください。`,
        };
      } catch (error) {
        if (error instanceof DailyEffortEntryError)
          return { error: error.message };
        throw error;
      }
    }

    if (intent === "saveDay") {
      const draft = readDailyEffortDraft(formData);
      try {
        const result = saveDailyEffortEntry(db, {
          ...target,
          totalWorkingHours: Number(draft.totalWorkingHours),
          rows: draft.rows
            .filter((row) => row.projectId || row.allocatedHours)
            .map((row) => ({
              allocationId: row.allocationId || undefined,
              projectId: row.projectId,
              taskId: row.taskId || undefined,
              allocatedHours: Number(row.allocatedHours),
              note: row.note || undefined,
            })),
        });
        return {
          success: `実績工数 ${result.allocationCount} 件を保存しました。`,
        };
      } catch (error) {
        if (error instanceof DailyEffortEntryError) {
          return { error: error.message, draft };
        }
        throw error;
      }
    }

    return { error: "不明な操作です。" };
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }
    logRouteError("work-logs.$date", error);
    return { error: "保存に失敗しました。" };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "日別工数実績入力 | kosu" },
];

export default function WorkLogEntry({ actionData }: Route.ComponentProps) {
  const {
    closeStatus,
    currentMemberId,
    today,
    workDate,
    month,
    workLog,
    allocations,
    assignedProjects,
    activeTasks,
    referencedOnlyProjectIds,
    targetMember,
    isLocked,
    projectEffortContext,
  } = useLoaderData<typeof loader>();
  const previousDate = addCalendarDays(workDate, -1);
  const nextDate = addCalendarDays(workDate, 1);
  const memberQuery =
    targetMember.id !== currentMemberId ? `?memberId=${targetMember.id}` : "";
  const weekQuery = new URLSearchParams({ date: workDate });
  if (targetMember.id !== currentMemberId)
    weekQuery.set("memberId", targetMember.id);
  const returnedDraft = (
    actionData as { draft?: DailyEffortFormDraft } | undefined
  )?.draft;
  const initialDraft: DailyEffortFormDraft = returnedDraft ?? {
    totalWorkingHours: workLog ? String(workLog.totalWorkingHours) : "",
    rows: allocations.map((allocation) => ({
      allocationId: allocation.id,
      projectId: allocation.projectId,
      taskId: allocation.taskId ?? "",
      allocatedHours: String(allocation.allocatedHours),
      note: allocation.note ?? "",
    })),
  };
  const weekday = getWeekdayLabel(workDate);
  const isSunday = isSundayDate(workDate);
  const isSaturday = isSaturdayDate(workDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            日別工数実績入力
          </h1>
          <p className="text-sm text-slate-600">
            {targetMember.displayName} · {workDate}（{weekday}） · {month}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSunday ? <Badge tone="danger">日曜</Badge> : null}
          {isSaturday ? <Badge tone="info">土曜</Badge> : null}
          <MonthlyCloseStatusBadge status={closeStatus} />
        </div>
      </div>

      <MonthlyCloseReadOnlyNotice month={month} status={closeStatus} />

      <div className="flex flex-wrap gap-2">
        <Link
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          to={`/work-logs/${previousDate}${memberQuery}`}
        >
          前日
        </Link>
        <Link
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          to={`/work-logs/${today}${memberQuery}`}
        >
          今日
        </Link>
        <Link
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          to={`/work-logs/${nextDate}${memberQuery}`}
        >
          翌日
        </Link>
        <Link
          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
          to={`/work-logs/week?${weekQuery}`}
        >
          週まとめ入力
        </Link>
      </div>

      {actionData?.error ? (
        <StatusMessage tone="danger">{actionData.error}</StatusMessage>
      ) : null}

      {actionData?.success ? (
        <StatusMessage tone="success">{actionData.success}</StatusMessage>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{workDate} の実績工数</CardTitle>
        </CardHeader>
        <CardContent>
          <DailyEntryEditor
            key={JSON.stringify(initialDraft)}
            activeTasks={activeTasks}
            assignedProjects={assignedProjects}
            initialDraft={initialDraft}
            isLocked={isLocked}
            projectEffortContext={projectEffortContext}
            referencedOnlyProjectIds={referencedOnlyProjectIds}
          />
        </CardContent>
      </Card>
    </div>
  );
}
