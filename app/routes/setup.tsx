import { Form, redirect } from "react-router";
import type { Route } from "./+types/setup";

import { EntryLayout, entryFontLinks } from "~/components/entry-layout";
import { Field, Input } from "~/components/ui/form";
import { createDatabaseConnection } from "~/db/client";
import { normalizeTimeZone } from "~/lib/time";
import {
  setupWorkspace,
  isSetupComplete,
  createMemberSession,
} from "~/services/auth";
import { setSessionCookie } from "~/services/session";

export const loader = async () => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    if (isSetupComplete(db)) {
      return redirect("/login");
    }

    return null;
  } finally {
    sqlite.close();
  }
};

export const action = async ({ request }: Route.ActionArgs) => {
  const formData = await request.formData();
  const { db, sqlite } = createDatabaseConnection();

  try {
    if (isSetupComplete(db)) {
      return redirect("/login");
    }

    const workspaceName = String(formData.get("workspaceName") ?? "").trim();
    const defaultTimezone = String(
      formData.get("defaultTimezone") ?? "",
    ).trim();
    const administratorName = String(
      formData.get("administratorName") ?? "",
    ).trim();
    const administratorEmail = String(
      formData.get("administratorEmail") ?? "",
    ).trim();
    const administratorPassword = String(
      formData.get("administratorPassword") ?? "",
    );
    const normalizedTimezone = normalizeTimeZone(defaultTimezone);

    if (
      !workspaceName ||
      !administratorName ||
      !administratorEmail ||
      administratorPassword.length < 8
    ) {
      return {
        error:
          "すべての必須項目を入力してください。パスワードは8文字以上です。",
      };
    }

    if (!normalizedTimezone) {
      return {
        error: "有効なタイムゾーンを入力してください（例: Asia/Tokyo）。",
      };
    }

    const { administrator } = await setupWorkspace(db, {
      workspaceName,
      defaultTimezone: normalizedTimezone,
      administratorName,
      administratorEmail,
      administratorPassword,
    });

    const session = createMemberSession(db, administrator.id);

    return redirect("/dashboard", {
      headers: { "Set-Cookie": setSessionCookie(session.id) },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Setup is already complete"
    ) {
      return redirect("/login");
    }

    throw error;
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [
  { title: "初期セットアップ | kosu" },
];

export const links: Route.LinksFunction = () => entryFontLinks;

export default function Setup({ actionData }: Route.ComponentProps) {
  return (
    <EntryLayout
      title="初期セットアップ"
      lead="ワークスペースと最初の管理者を登録します。ワークスペース名とタイムゾーンは、あとから設定画面で変更できます。"
      error={actionData?.error}
    >
      <Form method="post" className="space-y-8">
        <fieldset className="entry-group">
          <legend>ワークスペース</legend>
          <Field label="ワークスペース名">
            <Input name="workspaceName" required />
          </Field>
          <Field label="タイムゾーン" help="例: Asia/Tokyo">
            <Input name="defaultTimezone" defaultValue="Asia/Tokyo" required />
          </Field>
        </fieldset>
        <fieldset className="entry-group">
          <legend>管理者</legend>
          <Field label="管理者氏名">
            <Input name="administratorName" autoComplete="name" required />
          </Field>
          <Field label="管理者メールアドレス">
            <Input
              name="administratorEmail"
              type="email"
              autoComplete="email"
              required
            />
          </Field>
          <Field label="管理者パスワード" help="8文字以上">
            <Input
              name="administratorPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
        </fieldset>
        <button type="submit" className="landing-action entry-submit">
          セットアップを完了する
        </button>
      </Form>
    </EntryLayout>
  );
}
