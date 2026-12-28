import { Form, Link, redirect, useLoaderData } from "react-router";
import type { Route } from "./+types/projects.$id";

import { Button } from "~/components/ui/button";
import { projectTypeLabels } from "~/lib/master-labels";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, Input, Select, SuggestInput } from "~/components/ui/form";
import { StatusMessage } from "~/components/ui/status-message";
import { Metric } from "~/components/ui/metric";
import { createDatabaseConnection } from "~/db/client";
import {
  archiveProject,
  findProjectById,
  listClientNames,
  unarchiveProject,
  updateProject,
} from "~/db/repositories/projects";
import { logRouteError } from "~/lib/log";
import { parseOptionalYen } from "~/lib/currency";
import { requireAdministrator } from "~/services/auth";
import { parseOptionalQuarterHours } from "~/lib/time";
import {
  getProjectEffortOverview,
  listUnconfirmedProjectMonths,
} from "~/services/project-effort";

export const loader = async ({
  request,
  params,
}: {
  request: Request;
  params: { id: string };
}) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);
    const project = findProjectById(db, params.id);

    if (!project) {
      throw new Response("Not found", { status: 404 });
    }

    return {
      project,
      clientNames: listClientNames(db),
      effort: getProjectEffortOverview(db, project.id),
      unconfirmedMonths: project.isArchived
        ? []
        : listUnconfirmedProjectMonths(db, project.id),
    };
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);

    const formData = await request.formData();
    const intent = String(formData.get("intent") ?? "update");

    if (intent === "archive") {
      archiveProject(db, params.id, new Date().toISOString());
      return redirect("/projects");
    }

    if (intent === "unarchive") {
      unarchiveProject(db, params.id);
      return redirect("/projects");
    }

    const code = String(formData.get("code") ?? "").trim();
    const name = String(formData.get("name") ?? "").trim();
    const projectType = String(formData.get("projectType") ?? "");
    const clientName = String(formData.get("clientName") ?? "").trim() || null;
    const description =
      String(formData.get("description") ?? "").trim() || null;
    const contractRevenueAmount = parseOptionalYen(
      formData.get("contractRevenueAmount"),
    );
    const laborCostBudgetAmount = parseOptionalYen(
      formData.get("laborCostBudgetAmount"),
    );
    const effortBudgetHours = parseOptionalQuarterHours(
      formData.get("effortBudgetHours"),
    );

    if (!code || !name || !projectType) {
      return { error: "コード、名前、タイプは必須です。" };
    }

    if (
      projectType !== "billable" &&
      projectType !== "internal" &&
      projectType !== "non_billable"
    ) {
      return { error: "案件タイプが不正です。" };
    }

    if (
      contractRevenueAmount === undefined ||
      laborCostBudgetAmount === undefined
    ) {
      return {
        error: "契約売上と人件費予算は0以上の整数（円）で入力してください。",
      };
    }

    if (effortBudgetHours === undefined) {
      return { error: "工数予算は0以上、0.25時間単位で入力してください。" };
    }

    updateProject(db, params.id, {
      code,
      name,
      projectType,
      clientName,
      description,
      contractRevenueAmount,
      laborCostBudgetAmount,
      effortBudgetHours,
    });

    return redirect("/projects");
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }
    logRouteError("projects.$id", error);
    return {
      error: "案件の更新に失敗しました。コードが重複している可能性があります。",
    };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [{ title: "案件編集 | kosu" }];

export default function EditProject({ actionData }: Route.ComponentProps) {
  const { clientNames, project, effort, unconfirmedMonths } =
    useLoaderData<typeof loader>();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>案件編集</CardTitle>
        </CardHeader>
        <CardContent>
          {actionData?.error ? (
            <StatusMessage className="mb-4" tone="danger">
              {actionData.error}
            </StatusMessage>
          ) : null}
          <p className="mb-4 text-sm text-slate-600">
            案件コード・名称・種別の変更は、過去の工数レポートにも反映されます。当時の分類を固定するものではなく、記録済みの時間や保存済みの原価単価は変更しません。
          </p>
          <Form method="post" className="space-y-4">
            <input name="intent" type="hidden" value="update" />
            <Field label="案件コード">
              <Input name="code" defaultValue={project.code} required />
            </Field>
            <Field label="案件名">
              <Input name="name" defaultValue={project.name} required />
            </Field>
            <Field label="タイプ">
              <Select
                defaultValue={project.projectType}
                name="projectType"
                required
              >
                {Object.entries(projectTypeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="クライアント名">
              <SuggestInput
                name="clientName"
                defaultValue={project.clientName ?? ""}
                suggestions={clientNames}
              />
            </Field>
            <Field label="説明">
              <Input
                name="description"
                defaultValue={project.description ?? ""}
              />
            </Field>
            <Field
              label="工数予算（時間）"
              help="案件全体で使える時間です。人件費予算（円）とは別に管理します。"
            >
              <Input
                defaultValue={project.effortBudgetHours ?? ""}
                min="0"
                name="effortBudgetHours"
                step="0.25"
                type="number"
              />
            </Field>
            <Field
              label="契約売上（税抜・円）"
              help="請求対象案件の契約金額です。管理者のみ表示されます。"
            >
              <Input
                defaultValue={project.contractRevenueAmount ?? ""}
                min="0"
                name="contractRevenueAmount"
                step="1"
                type="number"
              />
            </Field>
            <Field
              label="人件費予算（税抜・円）"
              help="直接人件費として使える上限です。管理者のみ表示されます。"
            >
              <Input
                defaultValue={project.laborCostBudgetAmount ?? ""}
                min="0"
                name="laborCostBudgetAmount"
                step="1"
                type="number"
              />
            </Field>
            {project.revenueOrBudgetAmount !== null &&
            project.contractRevenueAmount === null &&
            project.laborCostBudgetAmount === null ? (
              <StatusMessage tone="warning">
                旧「売上または予算」は{" "}
                {project.revenueOrBudgetAmount.toLocaleString()}{" "}
                円です。意味を自動判定できないため、契約売上または人件費予算として改めて入力してください。
              </StatusMessage>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary">
                保存する
              </Button>
              <Link
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                to={`/projects/${project.id}/tasks`}
              >
                タスク管理（任意）
              </Link>
              <Link
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                to={`/projects/${project.id}/assignments`}
              >
                アサイン管理
              </Link>
              <Link
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                to={`/reports/project-financials?projectId=${project.id}`}
              >
                案件財務レビュー
              </Link>
            </div>
          </Form>
          <p className="mt-4 text-sm text-slate-600">
            アーカイブすると新しい工数を入力できなくなりますが、記録済みの実績は残り、終了案件としてレポートで確認できます。
          </p>
          {project.isArchived ? null : (
            <p className="mt-2 text-sm text-slate-600">
              この案件の実績をすべて入力し、最後の月の工数を確定してからアーカイブしてください。原価も承認する場合は、アーカイブした後に最後の月を承認すると、確定労務粗利も保存されます。
            </p>
          )}
          {unconfirmedMonths.length > 0 ? (
            <StatusMessage className="mt-3" role="note" tone="warning">
              この案件の実績があり、工数が未確定の月:{" "}
              {unconfirmedMonths.slice(0, 3).map((month, index) => (
                <span key={month}>
                  {index > 0 ? "、" : ""}
                  <Link
                    className="font-semibold underline"
                    to={`/period-locks?month=${month}`}
                  >
                    {month}
                  </Link>
                </span>
              ))}
              {unconfirmedMonths.length > 3
                ? ` ほか ${unconfirmedMonths.length - 3} か月`
                : ""}
            </StatusMessage>
          ) : null}
          <Form
            className="mt-4"
            method="post"
            action={`/projects/${project.id}`}
          >
            <input
              name="intent"
              type="hidden"
              value={project.isArchived ? "unarchive" : "archive"}
            />
            <Button type="submit" variant="outline">
              {project.isArchived ? "アーカイブ解除" : "アーカイブ"}
            </Button>
          </Form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>案件工数</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <Metric
              label="工数予算"
              value={
                effort.effortBudgetHours === null
                  ? "未設定"
                  : `${effort.effortBudgetHours}h`
              }
            />
            <Metric label="割当済み" value={`${effort.plannedHours}h`} />
            <Metric label="実績" value={`${effort.actualHours}h`} />
            <Metric
              label="未割当枠"
              value={
                effort.unallocatedHours === null
                  ? "-"
                  : `${effort.unallocatedHours}h`
              }
              tone={
                effort.unallocatedHours !== null && effort.unallocatedHours < 0
                  ? "warning"
                  : "neutral"
              }
            />
            <Metric
              label="案件残工数"
              value={
                effort.remainingHours === null
                  ? "-"
                  : `${effort.remainingHours}h`
              }
              tone={
                effort.remainingHours !== null && effort.remainingHours < 0
                  ? "warning"
                  : "neutral"
              }
            />
            <Metric
              label="工数消化率"
              value={
                effort.consumptionRate === null
                  ? "-"
                  : `${(effort.consumptionRate * 100).toFixed(1)}%`
              }
              tone={
                effort.consumptionRate !== null && effort.consumptionRate > 1
                  ? "warning"
                  : "neutral"
              }
            />
          </div>
          {effort.isOverPlanned || effort.isOverActual ? (
            <StatusMessage className="mt-4" tone="warning">
              {effort.isOverActual
                ? "実績工数が工数予算を超過しています。"
                : "割当済み工数が工数予算を超過しています。"}
            </StatusMessage>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
