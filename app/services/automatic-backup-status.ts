import { readFileSync } from "node:fs";
import path from "node:path";

import type { KosuDatabase } from "~/db/client";
import { resolveDatabaseConfig } from "~/db/config";
import { findWorkspace } from "~/db/repositories/workspace";
import { parseStoredTimestamp } from "~/lib/time";

const overdueAfterMs = 48 * 60 * 60 * 1000;

export type AutomaticBackupStatus = {
  enabled: boolean;
  directory: string;
  retained: number;
  lastSuccessAt: string | null;
  /** 最後の成功より後に失敗したときだけ入る。 */
  lastFailure: { at: string; message: string } | null;
};

/**
 * 起動処理（scripts/install/automatic-backup.mjs）が書いた状態を読む。保存先が共有フォルダーだと
 * 応答を待たされることがあるため、画面からはバックアップのフォルダーを直接読まない。
 * 記録がない起動方法や、読めない記録のときは null。
 */
export function readAutomaticBackupStatus(): AutomaticBackupStatus | null {
  try {
    const status: unknown = JSON.parse(
      readFileSync(
        path.join(resolveDatabaseConfig().dataDir, "backup-status.json"),
        "utf8",
      ),
    );
    return isAutomaticBackupStatus(status) ? status : null;
  } catch {
    return null;
  }
}

/** 有効なのに48時間以上成功していないとき、最後に成功した日時を返す。問題がなければ null。 */
export function getOverdueAutomaticBackup(
  db: KosuDatabase,
  status = readAutomaticBackupStatus(),
  referenceTime = new Date(),
): { lastSuccessAt: string | null } | null {
  const workspace = findWorkspace(db);
  if (!status?.enabled || !workspace) return null;

  const since = parseStoredTimestamp(
    status.lastSuccessAt ?? workspace.createdAt,
  );
  return referenceTime.getTime() - since.getTime() > overdueAfterMs
    ? { lastSuccessAt: status.lastSuccessAt }
    : null;
}

function isAutomaticBackupStatus(
  value: unknown,
): value is AutomaticBackupStatus {
  if (typeof value !== "object" || value === null) return false;
  const status = value as Partial<AutomaticBackupStatus>;
  return (
    typeof status.enabled === "boolean" &&
    typeof status.directory === "string" &&
    typeof status.retained === "number" &&
    (status.lastSuccessAt === null || isTimestamp(status.lastSuccessAt)) &&
    (status.lastFailure === null ||
      (isTimestamp(status.lastFailure?.at) &&
        typeof status.lastFailure?.message === "string"))
  );
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}
