import { Form, Link, useLoaderData } from "react-router";
import { PlanningBalance } from "~/components/planning-balance";
import { getMonthlyAllocationOverview } from "~/services/monthly-allocation-overview";
import {
  confirmMonthlyPlan,
  MonthlyPlanReviewError,
} from "~/services/monthly-plan-review";
import type { Route } from "./+types/monthly-plans.admin";

import {
  MonthlyCloseReadOnlyNotice,
  MonthlyCloseStatusBadge,
} from "~/components/monthly-close-status";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/form";
import { DataTable } from "~/components/ui/table";
import { createDatabaseConnection, type KosuDatabase } from "~/db/client";
import {
  createMemberMonthlyCapacity,
  deleteMemberMonthlyCapacity,
  findCapacityByMemberAndMonth,
  findMemberMonthlyCapacityById,
  updateMemberMonthlyCapacity,
} from "~/db/repositories/member-monthly-capacities";
import {
  createMonthlyPlan,
  deleteMonthlyPlan,
  findMonthlyPlan,
  findMonthlyPlanById,
  listMonthlyPlansByMonth,
  updateMonthlyPlan,
} from "~/db/repositories/monthly-plans";
import {
  findMemberById,
  listMembers,
  withoutMemberFinancials,
} from "~/db/repositories/members";
import {
  findProjectById,
  listActiveProjects,
} from "~/db/repositories/projects";
import { logRouteError } from "~/lib/log";
import { isNonNegativeQuarterHour, isValidMonth } from "~/lib/time";
import { requireAdministrator } from "~/services/auth";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import { requireUnlockedMonth } from "~/services/period-lock";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";
import { getProjectEffortOverview } from "~/services/project-effort";

export const loader = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);
    const url = new URL(request.url);
    const { currentMonth } = getWorkspaceCalendarContext(db);
    const requestedMonth = url.searchParams.get("month");
    const month =
      requestedMonth && isValidMonth(requestedMonth)
        ? requestedMonth
        : currentMonth;
    const members = listMembers(db);
    const projects = listActiveProjects(db);
    const planRows = listMonthlyPlansByMonth(db, month).map((plan) => {
      const member = members.find((item) => item.id === plan.memberId);
      const project = findProjectById(db, plan.projectId);

      return {
        ...plan,
        memberName: member?.displayName ?? plan.memberId,
        projectName: project?.name ?? plan.projectId,
      };
    });

    const closeState = getMonthlyPeriodState(db, month);
    const projectEffort = projects.map((project) => ({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      ...getProjectEffortOverview(db, project.id),
    }));

    return {
      allocationOverview: getMonthlyAllocationOverview(db, month),
      month,
      isLocked: closeState.isProtected,
      closeStatus: closeState.status,
      members: members.map(withoutMemberFinancials),
      projects,
      planRows,
      projectEffort,
      capacities: members.map((m) => ({
        memberId: m.id,
        displayName: m.displayName,
        capacity: findCapacityByMemberAndMonth(db, m.id, month),
      })),
    };
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request }: Route.ActionArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);
    const formData = await request.formData();
    return db.transaction(
      (transaction) => {
        const db = transaction as unknown as KosuDatabase;
        const actor = requireAdministrator(db, request);
        const intent = String(formData.get("intent") ?? "");

        if (intent === "confirmPlan") {
          const revision = String(formData.get("revision") ?? "");
          confirmMonthlyPlan(db, {
            actorMemberId: actor.id,
            memberId: String(formData.get("memberId") ?? ""),
            month: String(formData.get("month") ?? ""),
            revision: /^\d+$/.test(revision) ? Number(revision) : NaN,
          });
          return null;
        }

        if (intent === "capacity") {
          const memberId = String(formData.get("memberId") ?? "");
          const month = String(formData.get("month") ?? "");
          const capacityHours = Number(formData.get("capacityHours") ?? 0);

          if (!isValidMonth(month)) {
            return { error: "月の形式は YYYY-MM で実在する月にしてください。" };
          }

          if (!isNonNegativeQuarterHour(capacityHours)) {
            return {
              error:
                "稼働可能時間は 0.25h 単位の 0 以上の値で入力してください。",
            };
          }

          requireUnlockedMonth(db, month);
          const existing = findCapacityByMemberAndMonth(db, memberId, month);

          if (existing) {
            updateMemberMonthlyCapacity(db, existing.id, { capacityHours });
          } else {
            createMemberMonthlyCapacity(db, { memberId, month, capacityHours });
          }
          return null;
        }

        if (intent === "plan") {
          const memberId = String(formData.get("memberId") ?? "");
          const projectId = String(formData.get("projectId") ?? "");
          const month = String(formData.get("month") ?? "");
          const assignmentRole = String(
            formData.get("assignmentRole") ?? "",
          ).trim();
          const plannedHours = Number(formData.get("plannedHours") ?? 0);

          if (!isValidMonth(month)) {
            return { error: "月の形式は YYYY-MM で実在する月にしてください。" };
          }

          if (!isNonNegativeQuarterHour(plannedHours)) {
            return {
              error: "予定工数は 0.25h 単位の 0 以上の値で入力してください。",
            };
          }

          requireUnlockedMonth(db, month);
          const existing = findMonthlyPlan(
            db,
            memberId,
            projectId,
            month,
            assignmentRole,
          );

          if (existing) {
            updateMonthlyPlan(db, existing.id, { plannedHours });
          } else {
            createMonthlyPlan(db, {
              memberId,
              projectId,
              month,
              assignmentRole,
              plannedHours,
              hourlyCostRateSnapshot:
                findMemberById(db, memberId)?.hourlyCostRate ?? null,
            });
          }
          return null;
        }

        if (intent === "updatePlan") {
          const id = String(formData.get("id") ?? "");
          const plan = findMonthlyPlanById(db, id);
          if (!plan) return { error: "対象の月次予定が見つかりません。" };
          const plannedHours = Number(formData.get("plannedHours") ?? 0);
          const assignmentRole = String(
            formData.get("assignmentRole") ?? "",
          ).trim();

          if (!isNonNegativeQuarterHour(plannedHours)) {
            return {
              error: "予定工数は 0.25h 単位の 0 以上の値で入力してください。",
            };
          }

          requireUnlockedMonth(db, plan.month);
          updateMonthlyPlan(db, id, { assignmentRole, plannedHours });
          return null;
        }

        if (intent === "deleteCapacity") {
          const id = String(formData.get("id") ?? "");
          const capacity = findMemberMonthlyCapacityById(db, id);
          if (!capacity)
            return { error: "対象のキャパシティが見つかりません。" };
          requireUnlockedMonth(db, capacity.month);
          deleteMemberMonthlyCapacity(db, id);
          return null;
        }

        if (intent === "deletePlan") {
          const id = String(formData.get("id") ?? "");
          const plan = findMonthlyPlanById(db, id);
          if (!plan) return { error: "対象の月次予定が見つかりません。" };
          requireUnlockedMonth(db, plan.month);
          deleteMonthlyPlan(db, id);
          return null;
        }

        return { error: "不明な操作です。" };
      },
      { behavior: "immediate" },
    );
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }
    if (error instanceof MonthlyPlanReviewError)
      return { error: error.message };
    logRouteError("monthly-plans.admin", error);
    return { error: "保存に失敗しました。" };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "月次予定工数入力 | kosu" },
];

export default function MonthlyPlansAdmin({
  actionData,
}: Route.ComponentProps) {
  const {
    allocationOverview,
    closeStatus,
    month,
    isLocked,
    members,
    projects,
    planRows,
    projectEffort,
    capacities,
  } = useLoaderData<typeof loader>();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            月次予定工数入力
          </h1>
          <p className="text-sm text-slate-600">
            月ごとの仕事の配分と予定上の余力を確認します。社内作業も含めて予定を登録してください。
          </p>
        </div>
        <MonthlyCloseStatusBadge status={closeStatus} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>対象月</CardTitle>
        </CardHeader>
        <CardContent>
          <Form
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
            method="get"
          >
            <div>
              <label className="text-sm font-medium text-slate-800">月</label>
              <Input
                className="mt-1"
                defaultValue={month}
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

      {actionData?.error ? (
        <p
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {actionData.error}
        </p>
      ) : null}

      <MonthlyCloseReadOnlyNotice month={month} status={closeStatus} />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>担当者ごとの月次配分</CardTitle>
            <Link
              className="text-sm font-medium text-indigo-700 underline"
              to={`/reports/planned-vs-actual?month=${month}`}
            >
              同じ月の実績と比較
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-slate-600">
            予定と稼働可能時間を確認すると、月単位の余力が分かります。予定確認は任意で、工数の提出とは別です。
          </p>
          <div
            className="overflow-x-auto"
            role="region"
            aria-label="月次配分一覧"
            tabIndex={0}
          >
            <table className="w-full whitespace-nowrap text-sm">
              <thead className="border-b border-slate-200 text-left text-slate-600">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 z-10 bg-white px-3 py-3"
                  >
                    担当者
                  </th>
                  {allocationOverview.projects.map((project) => (
                    <th
                      scope="col"
                      className="px-3 py-3 text-right"
                      key={project.projectId}
                    >
                      <span className="block">{project.projectName}</span>
                      <span className="block text-xs font-normal">
                        {project.projectCode}
                        {project.projectType === "internal"
                          ? " · 社内"
                          : project.projectType === "non_billable"
                            ? " · 非請求"
                            : ""}
                        {project.isArchived ? " · アーカイブ済み" : ""}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-3 text-right">
                    予定合計
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    稼働可能時間
                  </th>
                  <th scope="col" className="px-3 py-3">
                    予定確認
                  </th>
                  <th scope="col" className="px-3 py-3">
                    余力・超過
                  </th>
                  <th scope="col" className="px-3 py-3">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {allocationOverview.rows.map((row) => {
                  const cells = new Map(
                    row.cells.map((cell) => [cell.projectId, cell]),
                  );
                  return (
                    <tr
                      key={row.memberId}
                      className="border-b border-slate-100"
                    >
                      <th
                        scope="row"
                        className="sticky left-0 bg-white px-3 py-3 text-left font-medium"
                      >
                        {row.memberName}
                        {!row.isActive ? (
                          <span className="block text-xs text-slate-500">
                            無効メンバー
                          </span>
                        ) : null}
                      </th>
                      {allocationOverview.projects.map((project) => {
                        const cell = cells.get(project.projectId);
                        return (
                          <td
                            className="px-3 py-3 text-right tabular-nums"
                            key={project.projectId}
                          >
                            {cell ? `${cell.plannedHours}h` : "—"}
                            {cell?.assignmentRemoved ? (
                              <span className="block text-xs text-slate-500">
                                アサインなし
                              </span>
                            ) : null}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">
                        {row.totalPlanned}h
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {row.capacityHours === null
                          ? "未設定"
                          : `${row.capacityHours}h`}
                      </td>
                      <td className="px-3 py-3">
                        {row.isConfirmed ? "確認済み" : "未確認"}
                      </td>
                      <td className="px-3 py-3">
                        <PlanningBalance value={row} />
                      </td>
                      <td className="px-3 py-3">
                        {row.isActive ? (
                          <Form
                            method="post"
                            action={`/monthly-plans/admin?month=${month}`}
                          >
                            <input
                              type="hidden"
                              name="intent"
                              value="confirmPlan"
                            />
                            <input
                              type="hidden"
                              name="memberId"
                              value={row.memberId}
                            />
                            <input type="hidden" name="month" value={month} />
                            <input
                              type="hidden"
                              name="revision"
                              value={row.revision}
                            />
                            <Button
                              type="submit"
                              variant="secondary"
                              disabled={isLocked || row.isConfirmed}
                              aria-label={`${row.memberName}の予定を確認`}
                            >
                              予定を確認
                            </Button>
                          </Form>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {allocationOverview.rows.length === 0 ? (
            <p className="py-4 text-sm text-slate-500">
              対象のメンバーがいません。
            </p>
          ) : null}
          <p className="mt-3 text-xs text-slate-500">
            余力は月単位の目安です。週ごとの空きや担当できる業務は別途確認してください。予定・稼働可能時間を変更すると未確認に戻ります。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>案件工数予算と割当</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={["案件", "工数予算", "全期間の割当", "未割当枠", "状態"]}
            emptyMessage="有効な案件がありません。"
            rows={projectEffort.map((item) => [
              `${item.projectCode} ${item.projectName}`,
              item.effortBudgetHours === null
                ? "未設定"
                : `${item.effortBudgetHours}h`,
              `${item.plannedHours}h`,
              item.unallocatedHours === null
                ? "-"
                : `${item.unallocatedHours}h`,
              item.isOverPlanned ? (
                <span className="font-medium text-amber-700">予算超過</span>
              ) : (
                "範囲内"
              ),
            ])}
          />
          <p className="mt-3 text-sm text-slate-500">
            工数予算を超えても予定は保存されます。必要な作業を止めず、超過を管理判断として表示します。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>案件別予定工数を追加</CardTitle>
        </CardHeader>
        <CardContent>
          <Form
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
            method="post"
            action={`/monthly-plans/admin?month=${month}`}
          >
            <input name="intent" type="hidden" value="plan" />
            <input name="month" type="hidden" value={month} />
            <div>
              <label className="text-sm font-medium text-slate-800">
                メンバー
              </label>
              <select
                className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                disabled={isLocked}
                name="memberId"
                required
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-800">案件</label>
              <select
                className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                disabled={isLocked}
                name="projectId"
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-800">
                担当ロール
              </label>
              <input
                className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                disabled={isLocked}
                name="assignmentRole"
                type="text"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-800">
                予定工数
              </label>
              <input
                className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                disabled={isLocked}
                name="plannedHours"
                type="number"
                step="0.25"
                required
              />
            </div>
            <Button disabled={isLocked} type="submit" variant="primary">
              追加
            </Button>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>登録済みの案件別予定工数</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={["担当者", "案件", "担当ロール", "予定工数", "操作"]}
            emptyMessage={`${month} の案件別予定工数はまだありません。`}
            rows={planRows.map((plan) => [
              plan.memberName,
              plan.projectName,
              <Input
                key={`${plan.id}-role`}
                className="min-w-32"
                defaultValue={plan.assignmentRole}
                disabled={isLocked}
                form={`plan-${plan.id}`}
                name="assignmentRole"
                type="text"
              />,
              <Input
                key={`${plan.id}-hours`}
                className="w-28"
                defaultValue={plan.plannedHours}
                disabled={isLocked}
                form={`plan-${plan.id}`}
                name="plannedHours"
                step="0.25"
                type="number"
                required
              />,
              <Form
                key={plan.id}
                className="flex gap-2"
                id={`plan-${plan.id}`}
                method="post"
                action={`/monthly-plans/admin?month=${month}`}
              >
                <input name="id" type="hidden" value={plan.id} />
                <input name="month" type="hidden" value={month} />
                <Button
                  disabled={isLocked}
                  name="intent"
                  type="submit"
                  value="updatePlan"
                  variant="primary"
                >
                  保存
                </Button>
                <Button
                  disabled={isLocked}
                  name="intent"
                  type="submit"
                  value="deletePlan"
                  variant="danger"
                >
                  削除
                </Button>
              </Form>,
            ])}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>任意: 稼働可能時間</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-slate-600">
            担当者ごとの月次稼働可能時間を入れると、予定工数の不足や超過を確認できます。案件別予定工数だけで運用する場合は未入力で構いません。
          </p>
          <DataTable
            columns={["担当者", "稼働可能時間", "操作"]}
            emptyMessage="該当データがありません。"
            rows={capacities.map(({ memberId, displayName, capacity }) => [
              displayName,
              <Form
                key={memberId}
                className="flex gap-2"
                method="post"
                action={`/monthly-plans/admin?month=${month}`}
              >
                <input name="intent" type="hidden" value="capacity" />
                <input name="memberId" type="hidden" value={memberId} />
                <input name="month" type="hidden" value={month} />
                <Input
                  className="w-24"
                  defaultValue={capacity?.capacityHours ?? ""}
                  disabled={isLocked}
                  name="capacityHours"
                  type="number"
                  step="0.25"
                />
                <Button disabled={isLocked} type="submit" variant="primary">
                  保存
                </Button>
                {capacity ? (
                  <>
                    <input name="id" type="hidden" value={capacity.id} />
                    <input name="month" type="hidden" value={month} />
                    <Button
                      disabled={isLocked}
                      formAction={`/monthly-plans/admin?month=${month}`}
                      name="intent"
                      type="submit"
                      value="deleteCapacity"
                      variant="danger"
                    >
                      削除
                    </Button>
                  </>
                ) : null}
              </Form>,
            ])}
          />
        </CardContent>
      </Card>
    </div>
  );
}
