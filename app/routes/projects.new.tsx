import { Form, redirect } from "react-router";
import type { Route } from "./+types/projects.new";

import { Button } from "~/components/ui/button";
import { projectTypeLabels } from "~/lib/master-labels";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, Input, Select, SuggestInput } from "~/components/ui/form";
import { StatusMessage } from "~/components/ui/status-message";
import { createDatabaseConnection } from "~/db/client";
import { createProject, listClientNames } from "~/db/repositories/projects";
import { logRouteError } from "~/lib/log";
import { parseOptionalYen } from "~/lib/currency";
import { requireAdministrator } from "~/services/auth";
import { parseOptionalQuarterHours } from "~/lib/time";

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);
    return { clientNames: listClientNames(db) };
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request }: Route.ActionArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);

    const formData = await request.formData();
    const code = String(formData.get("code") ?? "").trim();
    const name = String(formData.get("name") ?? "").trim();
    const projectType = String(formData.get("projectType") ?? "");
    const clientName =
      String(formData.get("clientName") ?? "").trim() || undefined;
    const description =
      String(formData.get("description") ?? "").trim() || undefined;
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

    createProject(db, {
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
    logRouteError("projects.new", error);
    return {
      error: "案件の作成に失敗しました。コードが重複している可能性があります。",
    };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [{ title: "案件追加 | kosu" }];

export default function NewProject({
  actionData,
  loaderData,
}: Route.ComponentProps) {
  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>案件追加</CardTitle>
        </CardHeader>
        <CardContent>
          {actionData?.error ? (
            <StatusMessage className="mb-4" tone="danger">
              {actionData.error}
            </StatusMessage>
          ) : null}
          <Form method="post" className="space-y-4">
            <Field label="案件コード">
              <Input name="code" required />
            </Field>
            <Field label="案件名">
              <Input name="name" required />
            </Field>
            <Field label="タイプ">
              <Select name="projectType" required>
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
                suggestions={loaderData.clientNames}
              />
            </Field>
            <Field label="説明">
              <Input name="description" />
            </Field>
            <Field
              label="工数予算（時間）"
              help="案件全体で使える時間です。未設定でも運用できます。"
            >
              <Input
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
                min="0"
                name="laborCostBudgetAmount"
                step="1"
                type="number"
              />
            </Field>
            <Button type="submit" variant="primary">
              作成する
            </Button>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
