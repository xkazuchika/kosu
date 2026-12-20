import { Form, redirect } from "react-router";
import type { Route } from "./+types/login";

import { EntryLayout, entryFontLinks } from "~/components/entry-layout";
import { Field, Input } from "~/components/ui/form";
import { createDatabaseConnection } from "~/db/client";
import { logWarn } from "~/lib/log";
import {
  authenticateMember,
  createMemberSession,
  isSetupComplete,
} from "~/services/auth";
import {
  getClientKeyFromRequest,
  isLoginThrottled,
  recordLoginFailure,
} from "~/services/login-rate-limit";
import { setSessionCookie } from "~/services/session";

export const loader = async () => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    if (!isSetupComplete(db)) {
      return redirect("/setup");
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
    if (!isSetupComplete(db)) {
      return redirect("/setup");
    }

    const clientKey = getClientKeyFromRequest(request);

    if (isLoginThrottled(clientKey)) {
      logWarn(
        "auth.login_throttled",
        "ログイン試行がレート制限により拒否されました",
        { clientKey },
      );
      return new Response("Too Many Requests", { status: 429 });
    }

    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    const member = await authenticateMember(db, { email, password });

    if (!member) {
      recordLoginFailure(clientKey);
      logWarn("auth.login_failed", "ログイン認証に失敗しました", {
        emailDomain: emailDomainOf(email),
      });
      return { error: "メールアドレスまたはパスワードが正しくありません。" };
    }

    const session = createMemberSession(db, member.id);

    return redirect("/dashboard", {
      headers: { "Set-Cookie": setSessionCookie(session.id) },
    });
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [{ title: "ログイン | kosu" }];

export const links: Route.LinksFunction = () => entryFontLinks;

function emailDomainOf(email: string) {
  const atIndex = email.lastIndexOf("@");

  return atIndex > 0 ? email.slice(atIndex + 1) : "";
}

export default function Login({ actionData }: Route.ComponentProps) {
  return (
    <EntryLayout title="ログイン" error={actionData?.error}>
      <Form method="post" className="space-y-5">
        <Field label="メールアドレス">
          <Input name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="パスワード">
          <Input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>
        <button type="submit" className="landing-action entry-submit">
          ログイン
        </button>
      </Form>
    </EntryLayout>
  );
}
