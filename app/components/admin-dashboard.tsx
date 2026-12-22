import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FolderKanban,
} from "lucide-react";
import { Link } from "react-router";

import { SectionHeading, SummaryCard } from "~/components/dashboard-sections";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { EmptyState } from "~/components/ui/empty-state";
import { projectTypeLabels } from "~/lib/master-labels";
import type { DashboardData, MemberLink } from "~/services/dashboard";

export function AdminDashboard({ data }: { data: DashboardData }) {
  return (
    <section className="space-y-4">
      <SectionHeading
        description="チームの入力状況と運用上の確認点です。"
        title="管理者ダッシュボード"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SummaryCard
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="月次工数提出"
          to="/period-locks"
        >
          <p className="text-3xl font-semibold">
            {data.teamSubmissionStatus?.submitted}/
            {data.teamSubmissionStatus?.required}
          </p>
          <p className="text-sm text-slate-600">提出済み / 対象</p>
        </SummaryCard>
        <SummaryCard
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="本日入力状況"
          to="/reports"
        >
          <p className="text-3xl font-semibold">
            {data.teamInputStatus?.withEntry}/{data.teamInputStatus?.total}
          </p>
          <p className="text-sm text-slate-600">メンバー</p>
        </SummaryCard>

        <SummaryCard
          icon={<AlertTriangle className="h-4 w-4" />}
          label="未割当・超過"
          to="/reports"
        >
          <p className="text-3xl font-semibold">
            {data.teamInputStatus?.withIncompleteAllocation}
          </p>
          <p className="text-sm text-slate-600">メンバー</p>
        </SummaryCard>

        <SummaryCard
          icon={<BarChart3 className="h-4 w-4" />}
          label="予定超過メンバー"
          to="/monthly-plans/admin"
        >
          <p className="text-3xl font-semibold">
            {data.overplannedMembers?.length}
          </p>
          <p className="text-sm text-slate-600">名</p>
        </SummaryCard>

        <SummaryCard
          icon={<FolderKanban className="h-4 w-4" />}
          label="アクティブ案件"
          to="/projects"
        >
          <p className="text-3xl font-semibold">
            {data.projectSummaries?.length}
          </p>
          <p className="text-sm text-slate-600">件</p>
        </SummaryCard>
      </div>

      <MemberLinksCard
        members={data.teamInputStatus?.missing}
        title="今日まだ入力していないメンバー"
      />
      <MemberLinksCard
        members={data.teamSubmissionStatus?.drafts}
        title="月次工数が下書きのメンバー"
      />

      <Card>
        <CardHeader>
          <CardTitle>案件サマリー（{data.currentMonth}）</CardTitle>
        </CardHeader>
        <CardContent>
          {data.projectSummaries?.length === 0 ? (
            <EmptyState
              description="アクティブな案件がありません。"
              title="案件がありません"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 text-left text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">案件</th>
                    <th className="py-2 pr-4">種別</th>
                    <th className="py-2 pr-4 text-right">予定</th>
                    <th className="py-2 pr-4 text-right">実績</th>
                  </tr>
                </thead>
                <tbody>
                  {data.projectSummaries?.map((project) => (
                    <tr key={project.id} className="border-b border-slate-100">
                      <td className="py-2 pr-4">
                        <Link
                          className="text-indigo-700 hover:underline"
                          to={`/projects/${project.id}`}
                        >
                          {project.code} {project.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">
                        {projectTypeLabels[project.projectType]}
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {project.plannedHours}h
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {project.actualHours}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function MemberLinksCard({
  members,
  title,
}: {
  members: MemberLink[] | undefined;
  title: string;
}) {
  if (!members?.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {members.map((member) => (
            <li key={member.memberId}>
              <Link
                className="text-sm font-medium text-indigo-700 hover:underline"
                to={member.href}
              >
                {member.displayName}
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
