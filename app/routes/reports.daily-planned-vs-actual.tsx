import { Form, Link, useLoaderData } from "react-router";
import type { Route } from "./+types/reports.daily-planned-vs-actual";

import { MonthlyCloseStatusBadge } from "~/components/monthly-close-status";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { EmptyState } from "~/components/ui/empty-state";
import { createDatabaseConnection } from "~/db/client";
import { findMemberById, listMembers } from "~/db/repositories/members";
import {
  formatHours,
  getWeekdayLabel,
  isSaturdayDate,
  isSundayDate,
  isValidMonth,
} from "~/lib/time";
import { getSessionMember } from "~/services/auth";
import { getDailyPlanComparison } from "~/services/daily-plan-comparison";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

export const loader = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    const currentMember = getSessionMember(db, request);

    if (!currentMember) {
      throw new Response("Unauthorized", { status: 401 });
    }

    const url = new URL(request.url);
    const { currentMonth, today } = getWorkspaceCalendarContext(db);
    const requestedMonth = url.searchParams.get("month");
    const month =
      requestedMonth && isValidMonth(requestedMonth)
        ? requestedMonth
        : currentMonth;
    const isAdmin = currentMember.role === "admin";
    const requestedMemberId = url.searchParams.get("memberId");
    const targetMember = findMemberById(
      db,
      isAdmin && requestedMemberId ? requestedMemberId : currentMember.id,
    );

    if (!targetMember) {
      throw new Response("Not found", { status: 404 });
    }

    const toOption = (member: {
      id: string;
      displayName: string;
      isActive: boolean;
    }) => ({
      id: member.id,
      displayName: member.displayName,
      isActive: member.isActive,
    });

    return {
      ...getDailyPlanComparison(db, {
        memberId: targetMember.id,
        month,
        today,
      }),
      closeStatus: getMonthlyPeriodState(db, month).status,
      isAdmin,
      members: isAdmin ? listMembers(db).map(toOption) : [],
      memberQuery:
        targetMember.id === currentMember.id
          ? ""
          : `memberId=${encodeURIComponent(targetMember.id)}`,
      month,
      targetMember: toOption(targetMember),
      today,
    };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "日別予定工数対実績工数 | kosu" },
];

type ComparisonRow = Awaited<ReturnType<typeof loader>>["rows"][number];

function formatVariance(value: number) {
  return `${value > 0 ? "+" : ""}${formatHours(value)}`;
}

function memberLabel(member: { displayName: string; isActive: boolean }) {
  return `${member.displayName}${member.isActive ? "" : "（無効）"}`;
}

export default function DailyPlannedVsActual() {
  const data = useLoaderData<typeof loader>();
  const { summary } = data;
  const dailyPlansHref = `/daily-plans?month=${data.month}${data.memberQuery ? `&${data.memberQuery}` : ""}`;
  const monthlyReportHref = `/reports/planned-vs-actual?month=${data.month}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            日別予定工数対実績工数
          </h1>
          <p className="text-sm text-slate-600">
            {memberLabel(data.targetMember)}
            の日別予定と実績を1日ずつ比べます。月次予定ではなく日別予定を使うため、予定の合計は月次のレポートと異なることがあります。
          </p>
          <p className="mt-2 text-sm">
            <Link
              className="font-bold text-indigo-700 underline"
              to={monthlyReportHref}
            >
              月次の予定と実績を比べる
            </Link>
          </p>
        </div>
        <MonthlyCloseStatusBadge month={data.month} status={data.closeStatus} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>対象</CardTitle>
        </CardHeader>
        <CardContent>
          <Form
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
            key={`${data.targetMember.id}-${data.month}`}
            method="get"
          >
            {data.isAdmin ? (
              <div>
                <label
                  className="text-sm font-medium text-slate-800"
                  htmlFor="comparison-member"
                >
                  対象メンバー
                </label>
                <select
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  defaultValue={data.targetMember.id}
                  id="comparison-member"
                  name="memberId"
                >
                  {data.members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {memberLabel(member)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label
                className="text-sm font-medium text-slate-800"
                htmlFor="comparison-month"
              >
                月
              </label>
              <input
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                defaultValue={data.month}
                id="comparison-month"
                name="month"
                type="month"
              />
            </div>
            <Button type="submit" variant="primary">
              表示
            </Button>
          </Form>
        </CardContent>
      </Card>

      {data.hasDailyPlans ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>合計</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                <Figure
                  label="予定"
                  value={formatHours(summary.plannedHours)}
                />
                <Figure label="実績" value={formatHours(summary.actualHours)} />
                <Figure
                  label="差分（実績 - 予定）"
                  value={formatVariance(summary.variance)}
                />
                <Figure
                  label="これからの予定"
                  value={formatHours(summary.upcomingPlannedHours)}
                />
              </dl>
              <p className="text-sm text-slate-600">
                予定・実績・差分は、昨日までの日と、実績を入力済みの日の合計です。
                {summary.missingActualDays > 0
                  ? `予定があるのに実績が未入力の日が${summary.missingActualDays}日あります。`
                  : ""}
                {summary.unplannedDays > 0
                  ? `予定のない日の実績が${summary.unplannedDays}日あり、差分に含まれています。`
                  : ""}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>日ごとの比較</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] text-sm">
                  <thead className="border-b border-slate-200 text-left text-slate-600">
                    <tr>
                      <th className="py-2 pl-2 pr-4">日付</th>
                      <th className="py-2 pr-4 text-right">予定</th>
                      <th className="py-2 pr-4 text-right">実績</th>
                      <th className="py-2 pr-6 text-right">差分</th>
                      <th className="py-2 pr-4">案件別の内訳</th>
                      <th className="py-2">状態</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => (
                      <ComparisonTableRow
                        entryHref={`/work-logs/${row.date}${data.memberQuery ? `?${data.memberQuery}` : ""}`}
                        isToday={row.date === data.today}
                        key={row.date}
                        row={row}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <EmptyState
          actionHref={dailyPlansHref}
          actionLabel="日別予定を入力する"
          description="日別予定の入力は任意です。月次予定だけを使っている場合は、月次のレポートで予定と実績を比べられます。"
          secondaryActionHref={monthlyReportHref}
          secondaryActionLabel="月次のレポートを見る"
          title="この月の日別予定がありません"
        />
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="font-num mt-1 text-2xl font-bold text-slate-950">
        {value}
      </dd>
    </div>
  );
}

function ComparisonTableRow({
  entryHref,
  isToday,
  row,
}: {
  entryHref: string;
  isToday: boolean;
  row: ComparisonRow;
}) {
  const hasHours = row.projects.length > 0;
  const showComparison = row.isCompared && hasHours;
  const isSunday = isSundayDate(row.date);
  const isSaturday = isSaturdayDate(row.date);

  return (
    <tr
      className={`border-b border-slate-100 align-top ${isSunday ? "bg-rose-50/45" : isSaturday ? "bg-indigo-50/35" : ""}`}
    >
      <td className="whitespace-nowrap py-2 pl-2 pr-4">
        <Link
          className="font-medium text-indigo-700 underline"
          title="日別工数実績入力を開く"
          to={entryHref}
        >
          {row.date.slice(5)}（{getWeekdayLabel(row.date)}）
        </Link>
        {isToday ? (
          <span className="ml-2 font-bold text-amber-700">今日</span>
        ) : null}
      </td>
      <td className="py-2 pr-4 text-right">
        {hasHours ? formatHours(row.plannedHours) : "-"}
      </td>
      <td className="py-2 pr-4 text-right">
        {showComparison ? formatHours(row.actualHours) : "-"}
      </td>
      <td
        className={`py-2 pr-6 text-right ${showComparison && row.variance > 0 ? "text-amber-700" : ""}`}
      >
        {showComparison ? formatVariance(row.variance) : "-"}
      </td>
      <td className="py-2 pr-4">
        <ul className="space-y-1">
          {row.projects.map((project) => (
            <li key={project.projectId}>
              {project.projectName}
              {project.projectIsArchived ? " 終了（アーカイブ）" : ""}
              <span className="ml-2 inline-block text-slate-600">
                予定 {formatHours(project.plannedHours)}
                {row.isCompared ? (
                  <>
                    {" / 実績 "}
                    {formatHours(project.actualHours)}（
                    <span
                      className={
                        project.variance === 0 ? "" : "font-bold text-slate-950"
                      }
                    >
                      {formatVariance(project.variance)}
                    </span>
                    ）
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </td>
      <td className="py-2">
        <div className="flex flex-wrap gap-1">
          {row.isUpcoming ? <Badge>これから</Badge> : null}
          {row.isMissingActual ? (
            <Badge tone="warning">実績未入力</Badge>
          ) : null}
          {row.isUnplanned ? <Badge tone="info">予定なし</Badge> : null}
          {row.unallocatedHours !== 0 ? (
            <Badge tone="warning">
              {row.unallocatedHours > 0 ? "未配賦" : "配賦超過"}{" "}
              {formatHours(Math.abs(row.unallocatedHours))}
            </Badge>
          ) : null}
        </div>
      </td>
    </tr>
  );
}
