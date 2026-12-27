import { Link, useLoaderData } from "react-router";
import type { Route } from "./+types/dashboard";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
} from "lucide-react";

import { AdminDashboard } from "~/components/admin-dashboard";
import { SectionHeading, SummaryCard } from "~/components/dashboard-sections";
import { MonthlyCloseStatusBadge } from "~/components/monthly-close-status";
import { PreviousMonthNotice } from "~/components/previous-month-notice";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { EmptyState } from "~/components/ui/empty-state";
import { Metric } from "~/components/ui/metric";
import { StatusMessage } from "~/components/ui/status-message";
import { WorkflowMap } from "~/components/workflow-map";
import { createDatabaseConnection } from "~/db/client";
import { formatSignedHours, formatStoredTimestamp } from "~/lib/time";
import { requireAuth } from "~/services/auth";
import { getDashboardData } from "~/services/dashboard";

export const loader = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    return getDashboardData(db, requireAuth(db, request));
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "ダッシュボード | kosu" },
];

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const todayVariance =
    data.todayInput.totalWorkingHours - data.todayInput.allocatedHours;
  const allocationIssuesHref = `/work-logs?month=${data.currentMonth}&status=unbalanced`;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            ダッシュボード
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            今日の入力、今月の状態、次に見るべきことを確認します。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <MonthlyCloseStatusBadge
            month={data.currentMonth}
            status={data.closeStatus}
          />
        </div>
      </div>

      {data.returnedMonths.map(({ month, reason }) => (
        <StatusMessage key={month} role="note" tone="warning">
          {month} の月次工数が差し戻されました。理由: {reason}
          <Link
            className="ml-2 font-semibold underline"
            to={`/work-logs/month?month=${month}`}
          >
            {month} を直して再提出
          </Link>
        </StatusMessage>
      ))}

      {data.previousMonth ? (
        <PreviousMonthNotice previousMonth={data.previousMonth} />
      ) : null}

      {data.overdueBackup ? (
        <StatusMessage role="note" tone="warning">
          {data.overdueBackup.lastSuccessAt
            ? `自動バックアップが48時間以上成功していません（最後の成功: ${formatStoredTimestamp(data.overdueBackup.lastSuccessAt, data.timeZone)}）。`
            : "自動バックアップがまだ一度も作られていません。"}
          <Link className="ml-2 font-semibold underline" to="/settings">
            設定画面で状態を確認
          </Link>
        </StatusMessage>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden border-t-[3px] border-t-amber-500">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle>今日の作業</CardTitle>
                <p className="mt-1 text-sm text-slate-600">
                  {data.today} の実績工数を確認します。
                </p>
              </div>
              {!data.todayInput.hasEntry ? (
                <Badge tone="warning">未入力</Badge>
              ) : todayVariance === 0 ? (
                <Badge tone="success">完了</Badge>
              ) : (
                <Badge tone="warning">未割当</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-3">
              <Metric
                label="総稼働時間"
                value={`${data.todayInput.totalWorkingHours}h`}
              />
              <Metric
                label="実績工数"
                value={`${data.todayInput.allocatedHours}h`}
              />
              <Metric
                label="差分"
                tone={todayVariance === 0 ? "neutral" : "warning"}
                value={formatSignedHours(todayVariance)}
              />
            </div>
            <Link
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              to={`/work-logs/${data.today}`}
            >
              今日の実績工数を入力
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
            <Link
              className="ml-2 mt-5 inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
              to={`/work-logs/week?date=${data.today}`}
            >
              週まとめ入力
            </Link>
          </CardContent>
        </Card>

        <WorkflowMap />
      </section>

      <section className="space-y-3">
        <SectionHeading
          description="予定工数、実績工数、未割当を月単位で確認します。"
          title="今月の状態"
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard
            icon={<CalendarClock className="h-4 w-4" />}
            label="予定工数"
            to="/monthly-plans"
          >
            <p className="text-3xl font-semibold">
              {data.monthlySummary.plannedHours}h
            </p>
            {data.monthlySummary.capacityHours !== null ? (
              <p className="mt-1 text-sm text-slate-600">
                稼働可能時間 {data.monthlySummary.capacityHours}h
              </p>
            ) : null}
          </SummaryCard>

          <SummaryCard
            icon={<ClipboardList className="h-4 w-4" />}
            label="実績工数"
            to="/work-logs"
          >
            <p className="text-3xl font-semibold">
              {data.monthlySummary.actualHours}h
            </p>
            {data.monthlySummary.unallocatedHours !== 0 ? (
              <p className="mt-1 text-sm text-amber-700">
                予定差分{" "}
                {formatSignedHours(data.monthlySummary.unallocatedHours)}
              </p>
            ) : null}
          </SummaryCard>

          <SummaryCard
            icon={<AlertTriangle className="h-4 w-4" />}
            label="未割当・超過"
            to={allocationIssuesHref}
          >
            <p className="text-3xl font-semibold">
              {data.incompleteAllocationsCount}
            </p>
            <p className="text-sm text-slate-600">日</p>
          </SummaryCard>

          <SummaryCard
            icon={<CheckCircle2 className="h-4 w-4" />}
            label="月次工数提出"
            to={`/work-logs/month?month=${data.currentMonth}`}
          >
            <p className="text-2xl font-semibold">
              {!data.monthlySubmission.isRequired
                ? "対象外"
                : data.monthlySubmission.status === "submitted"
                  ? "提出済み"
                  : "下書き"}
            </p>
            {data.monthlySubmission.submittedAt ? (
              <p className="text-sm text-slate-600">
                {formatStoredTimestamp(
                  data.monthlySubmission.submittedAt,
                  data.timeZone,
                )}
              </p>
            ) : null}
          </SummaryCard>
        </div>
      </section>

      {data.incompleteAllocationsCount > 0 ? (
        <StatusMessage role="note" tone="warning">
          今月の未割当または超過の日が {data.incompleteAllocationsCount}{" "}
          件あります。
          <Link
            className="ml-2 font-semibold underline"
            to={allocationIssuesHref}
          >
            日別工数実績を確認
          </Link>
        </StatusMessage>
      ) : null}

      <section className="space-y-3">
        <SectionHeading
          description="実績工数と予定工数の対象になる案件です。"
          title="担当案件"
        />
        <Card>
          <CardContent>
            {data.assignedProjects.length === 0 ? (
              <EmptyState
                actionHref="/self-assign"
                actionLabel="自己アサインへ"
                description="実績工数や予定工数を入力するには、先に案件へのアサインが必要です。"
                title="担当案件がありません"
              />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.assignedProjects.map((project) => (
                  <li key={project.id}>
                    {data.isAdmin ? (
                      <Link
                        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium text-slate-800 hover:border-indigo-200 hover:bg-indigo-50/50"
                        to={`/projects/${project.id}`}
                      >
                        <FolderKanban
                          aria-hidden
                          className="h-4 w-4 text-indigo-500"
                        />
                        <span>
                          {project.code} {project.name}
                        </span>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium text-slate-800">
                        <FolderKanban
                          aria-hidden
                          className="h-4 w-4 text-indigo-500"
                        />
                        <span>
                          {project.code} {project.name}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {data.isAdmin ? <AdminDashboard data={data} /> : null}
    </div>
  );
}
