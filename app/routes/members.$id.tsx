import { Form, redirect, useLoaderData } from "react-router";
import type { Route } from "./+types/members.$id";

import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, Input, Select, SuggestInput } from "~/components/ui/form";
import { StatusMessage } from "~/components/ui/status-message";
import { createDatabaseConnection } from "~/db/client";
import {
  activateMember,
  deactivateMember,
  findMemberById,
  isLastActiveAdministrator,
  listActiveDepartmentNames,
  updateMember,
  withoutMemberPasswordHash,
} from "~/db/repositories/members";
import { deleteSessionsForMember } from "~/db/repositories/sessions";
import { requireAdministrator } from "~/services/auth";
import { clearLoginAttempts } from "~/services/login-rate-limit";
import { logRouteError } from "~/lib/log";
import { isValidCalendarDate } from "~/lib/time";
import { findProtectedMonthAddedByStartDate } from "~/services/monthly-effort-requirements";
import { hashPassword } from "~/lib/password";
import { parseOptionalHourlyCostRate } from "~/lib/currency";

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
    const member = findMemberById(db, params.id);

    if (!member) {
      throw new Response("Not found", { status: 404 });
    }

    return {
      member: withoutMemberPasswordHash(member),
      departmentNames: listActiveDepartmentNames(db),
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
    const target = findMemberById(db, params.id);

    if (!target) {
      return { error: "対象のメンバーが見つかりません。" };
    }

    if (intent === "deactivate") {
      if (isLastActiveAdministrator(db, target)) {
        return {
          error:
            "最後のアクティブ管理者は無効化できません。先にもう1名を管理者にしてください。",
        };
      }

      deactivateMember(db, params.id);
      return redirect("/members");
    }

    if (intent === "activate") {
      activateMember(db, params.id);
      return redirect("/members");
    }

    const displayName = String(formData.get("displayName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const role = String(formData.get("role") ?? "member");
    const departmentName =
      String(formData.get("departmentName") ?? "").trim() || null;
    const hourlyCostRate = parseOptionalHourlyCostRate(
      formData.get("hourlyCostRate"),
    );
    const startDate = String(formData.get("startDate") ?? "").trim() || null;
    const password = String(formData.get("password") ?? "");

    if (!displayName || !email) {
      return { error: "氏名とメールは必須です。" };
    }

    if (role !== "admin" && role !== "member") {
      return { error: "権限が不正です。" };
    }

    if (hourlyCostRate === undefined) {
      return { error: "時間あたり原価は 0 以上の整数で入力してください。" };
    }

    if (role !== target.role && isLastActiveAdministrator(db, target)) {
      return {
        error:
          "最後のアクティブ管理者は降格できません。先にもう1名を管理者にしてください。",
      };
    }

    if (startDate && !isValidCalendarDate(startDate)) {
      return { error: "利用開始日は実在する日付で入力してください。" };
    }

    const protectedMonth = findProtectedMonthAddedByStartDate(db, {
      memberId: target.id,
      startDate,
    });
    if (protectedMonth) {
      return {
        error: `${protectedMonth} は締めが始まっているため、その月より前を利用開始日にできません。先に月次締めを再オープンするか、翌月以降の日付にしてください。`,
      };
    }

    const updates: Parameters<typeof updateMember>[2] = {
      displayName,
      email,
      role,
      departmentName,
      hourlyCostRate,
      startDate,
    };

    if (password) {
      if (password.length < 8) {
        return { error: "パスワードは8文字以上です。" };
      }
      updates.passwordHash = await hashPassword(password);
    }

    updateMember(db, params.id, updates);

    if (password) {
      deleteSessionsForMember(db, params.id);
      clearLoginAttempts(email);
    }

    return redirect("/members");
  } catch (error) {
    logRouteError("members.$id", error);
    return {
      error:
        "メンバーの更新に失敗しました。メールアドレスが重複している可能性があります。",
    };
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "メンバー編集 | kosu" },
];

export default function EditMember({ actionData }: Route.ComponentProps) {
  const { departmentNames, member } = useLoaderData<typeof loader>();

  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>メンバー編集</CardTitle>
        </CardHeader>
        <CardContent>
          {actionData?.error ? (
            <StatusMessage className="mb-4" tone="danger">
              {actionData.error}
            </StatusMessage>
          ) : null}
          <p className="mb-4 text-sm text-slate-600">
            氏名・部署・操作権限の変更は、過去の工数レポートにも反映されます。当時の所属を固定するものではなく、記録済みの時間や保存済みの原価単価は変更しません。
          </p>
          <Form method="post" className="space-y-4">
            <input name="intent" type="hidden" value="update" />
            <Field label="氏名">
              <Input
                name="displayName"
                defaultValue={member.displayName}
                required
              />
            </Field>
            <Field label="メールアドレス">
              <Input
                name="email"
                type="email"
                defaultValue={member.email}
                required
              />
            </Field>
            <Field label="操作権限">
              <Select defaultValue={member.role} name="role" required>
                <option value="member">メンバー</option>
                <option value="admin">管理者</option>
              </Select>
            </Field>
            <Field label="部署">
              <SuggestInput
                name="departmentName"
                defaultValue={member.departmentName ?? ""}
                suggestions={departmentNames}
              />
            </Field>
            <Field
              label="利用開始日"
              help="工数の入力と提出を始める日。空欄なら登録日です"
            >
              <Input
                name="startDate"
                type="date"
                defaultValue={member.startDate ?? ""}
              />
            </Field>
            <Field label="時間あたり原価（円）" help="管理者のみ表示されます">
              <Input
                name="hourlyCostRate"
                type="number"
                min={0}
                step={1}
                defaultValue={member.hourlyCostRate ?? ""}
              />
            </Field>
            <Field label="新しいパスワード" help="変更しない場合は空欄のまま">
              <Input name="password" type="password" minLength={8} />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" variant="primary">
                保存する
              </Button>
            </div>
          </Form>
          <p className="mt-4 text-sm text-slate-600">
            無効化するとログインできなくなりますが、記録済みの実績は残り、レポートで確認できます。
          </p>
          <Form className="mt-4" method="post" action={`/members/${member.id}`}>
            <input
              name="intent"
              type="hidden"
              value={member.isActive ? "deactivate" : "activate"}
            />
            <Button type="submit" variant="outline">
              {member.isActive ? "無効化" : "有効化"}
            </Button>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
