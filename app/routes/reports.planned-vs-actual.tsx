import { Form, Link, useLoaderData } from "react-router";
import { PlanningBalance } from "~/components/planning-balance";
import { getMonthlyAllocationOverview } from "~/services/monthly-allocation-overview";
import type { Route } from "./+types/reports.planned-vs-actual";

import { MonthlyCloseStatusBadge } from "~/components/monthly-close-status";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { EmptyState } from "~/components/ui/empty-state";
import { createDatabaseConnection } from "~/db/client";
import { listPlannedVsActualByMonth } from "~/db/repositories/effort-allocations";
import { findCapacityByMemberAndMonth } from "~/db/repositories/member-monthly-capacities";
import { findMemberById, listMembers } from "~/db/repositories/members";
import { findProjectById } from "~/db/repositories/projects";
import { isValidMonth } from "~/lib/time";
import { getSessionMember } from "~/services/auth";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

export const loader = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    const member = getSessionMember(db, request);

    if (!member) {
      throw new Response("Unauthorized", { status: 401 });
    }

    const url = new URL(request.url);
    const { currentMonth } = getWorkspaceCalendarContext(db);
    const requestedMonth = url.searchParams.get("month");
    const month =
      requestedMonth && isValidMonth(requestedMonth)
        ? requestedMonth
        : currentMonth;

    const { allocations, plans } = listPlannedVsActualByMonth(db, month);
    const visibleMembers = listMembers(db).filter(
      (item) => member.role === "admin" || item.id === member.id,
    );

    const actualMap = new Map<string, number>();
    const actualByMember = new Map<string, number>();
    for (const a of allocations) {
      if (member.role !== "admin" && a.memberId !== member.id) continue;
      const key = `${a.memberId}|${a.projectId}`;
      actualMap.set(key, (actualMap.get(key) ?? 0) + a.allocatedHours);
      actualByMember.set(
        a.memberId,
        (actualByMember.get(a.memberId) ?? 0) + a.allocatedHours,
      );
    }

    const planMap = new Map<
      string,
      {
        memberId: string;
        projectId: string;
        plannedHours: number;
        roles: Set<string>;
      }
    >();
    const plannedByMember = new Map<string, number>();
    for (const p of plans) {
      if (member.role !== "admin" && p.memberId !== member.id) continue;
      const key = `${p.memberId}|${p.projectId}`;
      const existing = planMap.get(key) ?? {
        memberId: p.memberId,
        projectId: p.projectId,
        plannedHours: 0,
        roles: new Set<string>(),
      };
      existing.plannedHours += p.plannedHours;
      if (p.assignmentRole) existing.roles.add(p.assignmentRole);
      planMap.set(key, existing);
      plannedByMember.set(
        p.memberId,
        (plannedByMember.get(p.memberId) ?? 0) + p.plannedHours,
      );
    }

    const keys = new Set([...planMap.keys(), ...actualMap.keys()]);
    const rows = [...keys].map((key) => {
      const plan = planMap.get(key);
      const [memberId, projectId] = key.split("|");
      const actual = actualMap.get(key) ?? 0;
      const planned = plan?.plannedHours ?? 0;
      const rowMember = findMemberById(db, memberId);
      const rowProject = findProjectById(db, projectId);

      return {
        memberId,
        memberName: rowMember?.displayName ?? memberId,
        memberIsActive: rowMember?.isActive ?? false,
        projectId,
        projectName: rowProject?.name ?? projectId,
        projectIsArchived: rowProject?.isArchived ?? false,
        assignmentRole:
          plan && plan.roles.size > 0 ? [...plan.roles].join(" / ") : "-",
        plannedHours: planned,
        actualHours: actual,
        variance: actual - planned,
      };
    });

    const capacityRows = visibleMembers
      .map((visibleMember) => {
        const capacity = findCapacityByMemberAndMonth(
          db,
          visibleMember.id,
          month,
        );
        const capacityHours = capacity?.capacityHours ?? null;
        const totalPlanned = plannedByMember.get(visibleMember.id) ?? 0;
        const totalActual = actualByMember.get(visibleMember.id) ?? 0;

        return {
          memberId: visibleMember.id,
          memberName: visibleMember.displayName,
          capacityHours,
          totalPlanned,
          totalActual,
          unallocatedCapacity:
            capacityHours === null
              ? null
              : Math.max(capacityHours - totalPlanned, 0),
          overplannedHours:
            capacityHours === null
              ? null
              : Math.max(totalPlanned - capacityHours, 0),
        };
      })
      .filter(
        (row) =>
          row.capacityHours !== null ||
          row.totalPlanned > 0 ||
          row.totalActual > 0,
      );

    const planning = getMonthlyAllocationOverview(
      db,
      month,
      member.role === "admin" ? undefined : member.id,
    );
    const planningByMember = new Map(
      planning.rows.map((row) => [row.memberId, row]),
    );

    return {
      capacityRows: capacityRows.map((row) => {
        const summary = planningByMember.get(row.memberId);
        return {
          ...row,
          isActive: summary?.isActive ?? false,
          isConfirmed: summary?.isConfirmed ?? false,
          balanceHours: summary?.balanceHours ?? null,
          totalPlanned: summary?.totalPlanned ?? row.totalPlanned,
          capacityHours: summary?.capacityHours ?? row.capacityHours,
          unallocatedCapacity: summary?.availableHours ?? null,
          overplannedHours: summary?.overplannedHours ?? row.overplannedHours,
        };
      }),
      closeStatus: getMonthlyPeriodState(db, month).status,
      hasPlans: planMap.size > 0,
      isAdmin: member.role === "admin",
      month,
      planningState: planMap.size > 0 ? "ready" : "missing-plans",
      rows,
    };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "予定工数対実績工数 | kosu" },
];

export default function PlannedVsActual() {
  const data = useLoaderData<typeof loader>();

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            予定工数対実績工数
          </h1>
          <p className="text-sm text-slate-600">
            月次予定工数と実績工数を比較します。日別の総稼働時間は月別総稼働時間入力、案件別の実績工数は日別詳細から集計します。
          </p>
          <p className="mt-2 text-sm">
            <Link
              className="font-bold text-indigo-700 underline"
              to={`/reports/daily-planned-vs-actual?month=${data.month}`}
            >
              日別の予定と実績を比べる
            </Link>
          </p>
        </div>
        <MonthlyCloseStatusBadge month={data.month} status={data.closeStatus} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>フィルター</CardTitle>
        </CardHeader>
        <CardContent>
          <Form
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
            method="get"
          >
            <div>
              <label className="text-sm font-medium text-slate-800">月</label>
              <input
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                defaultValue={data.month}
                name="month"
                type="month"
              />
            </div>
            <Button type="submit" variant="primary">
              適用
            </Button>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>任意: 稼働可能時間との比較</CardTitle>
        </CardHeader>
        <CardContent>
          {data.capacityRows.length === 0 ? (
            <EmptyState
              description="案件別予定工数を登録すると、予定工数対実績工数を確認できます。稼働可能時間は任意です。"
              title="予定データがありません"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-sm">
                <thead className="border-b border-slate-200 text-left text-slate-600">
                  <tr>
                    {data.isAdmin ? (
                      <th className="py-2 pr-4">メンバー</th>
                    ) : null}
                    <th className="py-2 pr-4 text-right">稼働可能時間</th>
                    <th className="py-2 pr-4 text-right">予定</th>
                    <th className="py-2 pr-4 text-right">実績</th>
                    <th className="py-2 pr-4">予定確認</th>
                    <th className="py-2 pr-4">余力・超過</th>
                    <th className="py-2 text-right">予定超過</th>
                  </tr>
                </thead>
                <tbody>
                  {data.capacityRows.map((row) => (
                    <tr
                      key={row.memberId}
                      className="border-b border-slate-100"
                    >
                      {data.isAdmin ? (
                        <td className="py-2 pr-4">
                          {row.memberName}
                          {row.isActive ? "" : "（無効）"}
                        </td>
                      ) : null}
                      <td className="py-2 pr-4 text-right">
                        {row.capacityHours === null
                          ? "未設定"
                          : `${row.capacityHours}h`}
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {row.totalPlanned}h
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {row.totalActual}h
                      </td>
                      <td className="py-2 pr-4">
                        {row.isConfirmed ? "確認済み" : "未確認"}
                      </td>
                      <td className="py-2 pr-4">
                        <PlanningBalance value={row} />
                      </td>
                      <td
                        className={`py-2 text-right ${row.overplannedHours !== null && row.overplannedHours > 0 ? "text-red-700" : ""}`}
                      >
                        {row.overplannedHours === null
                          ? "-"
                          : `${row.overplannedHours}h`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>予定工数対実績工数</CardTitle>
        </CardHeader>
        <CardContent>
          {data.rows.length === 0 ? (
            <EmptyState
              description="月次予定工数を登録すると、案件別の予定工数対実績工数を確認できます。"
              title="月次予定工数がありません"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="border-b border-slate-200 text-left text-slate-600">
                  <tr>
                    {data.isAdmin ? (
                      <th className="py-2 pr-4">メンバー</th>
                    ) : null}
                    <th className="py-2 pr-4">案件</th>
                    <th className="py-2 pr-4">案件内の役割</th>
                    <th className="py-2 pr-4 text-right">予定</th>
                    <th className="py-2 pr-4 text-right">実績</th>
                    <th className="py-2 text-right">差分</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, index) => (
                    <tr key={index} className="border-b border-slate-100">
                      {data.isAdmin ? (
                        <td className="py-2 pr-4">
                          {row.memberName}
                          {row.memberIsActive ? "" : "（無効）"}
                        </td>
                      ) : null}
                      <td className="py-2 pr-4">
                        {row.projectName}
                        {row.projectIsArchived ? " 終了（アーカイブ）" : ""}
                      </td>
                      <td className="py-2 pr-4">{row.assignmentRole}</td>
                      <td className="py-2 pr-4 text-right">
                        {row.plannedHours}h
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {row.actualHours}h
                      </td>
                      <td
                        className={`py-2 text-right ${row.variance > 0 ? "text-amber-700" : ""}`}
                      >
                        {row.variance >= 0 ? "+" : ""}
                        {row.variance}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
