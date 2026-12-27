import type { ReactNode } from "react";

import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { StatusMessage } from "~/components/ui/status-message";
import { formatStoredTimestamp } from "~/lib/time";
import type { AutomaticBackupStatus } from "~/services/automatic-backup-status";

/** 設定画面で、自動バックアップが動いているかを確かめるための枠。 */
export function AutomaticBackupCard({
  isOverdue,
  status,
  timeZone,
}: {
  isOverdue: boolean;
  status: AutomaticBackupStatus | null;
  timeZone: string;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>自動バックアップ</CardTitle>
          {!status ? (
            <Badge tone="warning">動いていません</Badge>
          ) : !status.enabled ? (
            <Badge>オフ</Badge>
          ) : isOverdue || status.lastFailure ? (
            <Badge tone="warning">要確認</Badge>
          ) : (
            <Badge tone="success">有効</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {status?.enabled ? (
          <EnabledStatus
            isOverdue={isOverdue}
            status={status}
            timeZone={timeZone}
          />
        ) : (
          <p className="text-sm leading-6 text-slate-600">
            {status
              ? "KOSU_AUTO_BACKUP=off が設定されているため、自動では作りません。手動でバックアップしてください。"
              : "この起動方法では自動バックアップが動きません。start.bat、npm run start:local、Docker のいずれかで起動すると、1日1回作ります。"}
          </p>
        )}
        <p className="text-xs leading-5 text-slate-500">
          保存先の変更、手動のバックアップ、復元の手順は、運用ガイド（docs/install/operations.md）にあります。
        </p>
      </CardContent>
    </Card>
  );
}

function EnabledStatus({
  isOverdue,
  status,
  timeZone,
}: {
  isOverdue: boolean;
  status: AutomaticBackupStatus;
  timeZone: string;
}) {
  return (
    <>
      {status.lastFailure ? (
        <StatusMessage role="note" tone="warning">
          {formatStoredTimestamp(status.lastFailure.at, timeZone)}{" "}
          に失敗しました。{status.lastFailure.message}
          1時間ごとにやり直します。
        </StatusMessage>
      ) : isOverdue ? (
        <StatusMessage role="note" tone="warning">
          48時間以上、自動バックアップが作られていません。kosuの起動方法とサーバーのログを確認してください。
        </StatusMessage>
      ) : null}
      <dl className="space-y-3 text-sm">
        <Row label="最後に成功した日時">
          {status.lastSuccessAt
            ? formatStoredTimestamp(status.lastSuccessAt, timeZone)
            : "まだありません"}
        </Row>
        <Row label="残っている数">{status.retained}個</Row>
        <Row label="保存先">
          <span className="break-all">{status.directory}</span>
        </Row>
      </dl>
    </>
  );
}

function Row({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="sm:grid sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="font-semibold text-slate-600">{label}</dt>
      <dd className="text-slate-950">{children}</dd>
    </div>
  );
}
