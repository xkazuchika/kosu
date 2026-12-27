import { Form, redirect, useLoaderData } from "react-router";
import type { Route } from "./+types/settings";

import { AutomaticBackupCard } from "~/components/automatic-backup-card";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/form";
import { StatusMessage } from "~/components/ui/status-message";
import { createDatabaseConnection } from "~/db/client";
import { updateWorkspace, findWorkspace } from "~/db/repositories/workspace";
import { normalizeTimeZone } from "~/lib/time";
import { requireAdministrator } from "~/services/auth";
import {
  getOverdueAutomaticBackup,
  readAutomaticBackupStatus,
} from "~/services/automatic-backup-status";
import { getWorkspaceCalendarContext } from "~/services/workspace-calendar";

export const loader = async ({ request }: { request: Request }) => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    requireAdministrator(db, request);
    const workspace = findWorkspace(db);

    if (!workspace) {
      return redirect("/setup");
    }

    const calendar = getWorkspaceCalendarContext(db);

    const backupStatus = readAutomaticBackupStatus();

    return {
      workspace,
      timezoneWarning: calendar.timezoneWarning,
      timeZone: calendar.timeZone,
      backupStatus,
      isBackupOverdue: getOverdueAutomaticBackup(db, backupStatus) !== null,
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
    const displayName = String(formData.get("displayName") ?? "").trim();
    const defaultTimezone = String(
      formData.get("defaultTimezone") ?? "",
    ).trim();
    const normalizedTimezone = normalizeTimeZone(defaultTimezone);

    if (!displayName || !defaultTimezone) {
      return { error: "ワークスペース名とタイムゾーンは必須です。" };
    }

    if (!normalizedTimezone) {
      return {
        error: "有効なタイムゾーンを入力してください（例: Asia/Tokyo）。",
      };
    }

    const workspace = findWorkspace(db);

    if (!workspace) {
      return redirect("/setup");
    }

    updateWorkspace(db, workspace.id, {
      displayName,
      defaultTimezone: normalizedTimezone,
    });

    return redirect("/settings");
  } finally {
    sqlite.close();
  }
};

export const meta: Route.MetaFunction = () => [{ title: "設定 | kosu" }];

export default function Settings({ actionData }: Route.ComponentProps) {
  const {
    workspace,
    timezoneWarning,
    timeZone,
    backupStatus,
    isBackupOverdue,
  } = useLoaderData<typeof loader>();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>ワークスペース設定</CardTitle>
        </CardHeader>
        <CardContent>
          {timezoneWarning ? (
            <StatusMessage className="mb-4" role="alert" tone="warning">
              {timezoneWarning}
            </StatusMessage>
          ) : null}
          {actionData?.error ? (
            <StatusMessage className="mb-4" tone="danger">
              {actionData.error}
            </StatusMessage>
          ) : null}
          <Form method="post" className="space-y-4">
            <Field label="ワークスペース名">
              <Input
                name="displayName"
                defaultValue={workspace.displayName}
                required
              />
            </Field>
            <Field label="デフォルトタイムゾーン">
              <Input
                name="defaultTimezone"
                defaultValue={workspace.defaultTimezone}
                required
              />
            </Field>
            <Button type="submit" variant="primary">
              保存する
            </Button>
          </Form>
        </CardContent>
      </Card>
      <AutomaticBackupCard
        isOverdue={isBackupOverdue}
        status={backupStatus}
        timeZone={timeZone}
      />
    </div>
  );
}
