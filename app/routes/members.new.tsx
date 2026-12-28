import { Form, redirect } from "react-router";
import type { Route } from "./+types/members.new";

import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, Input, Select, SuggestInput } from "~/components/ui/form";
import { StatusMessage } from "~/components/ui/status-message";
import { createDatabaseConnection } from "~/db/client";
import {
  createMember,
  listActiveDepartmentNames,
} from "~/db/repositories/members";
import { requireAdministrator } from "~/services/auth";
import { parseOptionalHourlyCostRate } from "~/lib/currency";
import { logRouteError } from "~/lib/log";
import { isValidCalendarDate } from "~/lib/time";
import { findProtectedMonthAddedByStartDate } from "~/services/monthly-effort-requirements";
import { hashPassword } from "~/lib/password";

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);
    return { departmentNames: listActiveDepartmentNames(db) };
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request }: Route.ActionArgs) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);

    const formData = await request.formData();
    const displayName = String(formData.get("displayName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const role = String(formData.get("role") ?? "member");
    const departmentName =
      String(formData.get("departmentName") ?? "").trim() || undefined;
    const hourlyCostRate = parseOptionalHourlyCostRate(
      formData.get("hourlyCostRate"),
    );
    const startDate = String(formData.get("startDate") ?? "").trim() || null;
    const password = String(formData.get("password") ?? "");

    if (!displayName || !email || !password || password.length < 8) {
      return { error: "氏名、メール、8文字以上のパスワードは必須です。" };
    }

    if (role !== "admin" && role !== "member") {
      return { error: "権限が不正です。" };
    }

    if (hourlyCostRate === undefined) {
      return { error: "時間あたり原価は 0 以上の整数で入力してください。" };
    }

    if (startDate && !isValidCalendarDate(startDate)) {
      return { error: "利用開始日は実在する日付で入力してください。" };
    }

    const protectedMonth = findProtectedMonthAddedByStartDate(db, {
      startDate,
    });
    if (protectedMonth) {
      return {
        error: `${protectedMonth} は締めが始まっているため、その月より前を利用開始日にできません。先に月次締めを再オープンするか、翌月以降の日付にしてください。`,
      };
    }

    const passwordHash = await hashPassword(password);

    createMember(db, {
      displayName,
      email,
      passwordHash,
      role,
      departmentName,
      hourlyCostRate,
      startDate,
    });

    return redirect("/members");
  } catch (error) {
    logRouteError("members.new", error);
    return {
      error:
        "メンバーの作成に失敗しました。メールアドレスが重複している可能性があります。",
    };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "メンバー追加 | kosu" },
];

export default function NewMember({
  actionData,
  loaderData,
}: Route.ComponentProps) {
  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>メンバー追加</CardTitle>
        </CardHeader>
        <CardContent>
          {actionData?.error ? (
            <StatusMessage className="mb-4" tone="danger">
              {actionData.error}
            </StatusMessage>
          ) : null}
          <Form method="post" className="space-y-4">
            <Field label="氏名">
              <Input name="displayName" required />
            </Field>
            <Field label="メールアドレス">
              <Input name="email" type="email" required />
            </Field>
            <Field label="操作権限">
              <Select name="role" required>
                <option value="member">メンバー</option>
                <option value="admin">管理者</option>
              </Select>
            </Field>
            <Field label="部署">
              <SuggestInput
                name="departmentName"
                suggestions={loaderData.departmentNames}
              />
            </Field>
            <Field
              label="利用開始日"
              help="工数の入力と提出を始める日。空欄なら登録日です"
            >
              <Input name="startDate" type="date" />
            </Field>
            <Field label="時間あたり原価（円）" help="管理者のみ表示されます">
              <Input name="hourlyCostRate" type="number" min={0} step={1} />
            </Field>
            <Field label="パスワード">
              <Input name="password" type="password" minLength={8} required />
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
