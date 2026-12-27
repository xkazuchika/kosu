import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { clearInterval, setInterval } from "node:timers";
import Database from "better-sqlite3";
import { getCalendarDate, normalizeTimeZone } from "../../app/lib/time.ts";
import { backupDatabase } from "./backup.mjs";

const recentBackupsToKeep = 14;
const monthsToKeep = 12;
const checkIntervalMs = 60 * 60 * 1000;

/** 今日の日付。初期設定が済んでいなければ、保存するものがないので null。 */
function readWorkspaceDate(config, now) {
  if (!existsSync(config.databasePath)) return null;
  const db = new Database(config.databasePath, {
    readonly: true,
    fileMustExist: true,
  });
  try {
    const workspace = db
      .prepare(
        "SELECT default_timezone FROM workspace_settings ORDER BY created_at DESC LIMIT 1",
      )
      .get();
    return workspace
      ? getCalendarDate(
          now,
          normalizeTimeZone(workspace.default_timezone) ?? "UTC",
        )
      : null;
  } finally {
    db.close();
  }
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/**
 * このデータの自動バックアップだけを、新しい順に返す。ここに出ないものは削除の対象にもならない。
 * シンボリックリンクは isDirectory() が false になるため含まれない。
 */
function listAutomaticBackups(config) {
  const { directory } = config.automaticBackup;
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && /^auto-\d{4}-\d{2}-\d{2}$/.test(entry.name),
    )
    .flatMap((entry) => {
      const backup = path.join(directory, entry.name);
      const manifest = readJson(path.join(backup, "manifest.json"));
      return manifest?.kind === "automatic" &&
        entry.name === `auto-${manifest.date}` &&
        manifest.sourceDataDir === config.dataDir
        ? [{ path: backup, date: manifest.date, createdAt: manifest.createdAt }]
        : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

async function createAutomaticBackup(config, date) {
  const { directory, canCreateDirectory } = config.automaticBackup;
  if (canCreateDirectory)
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  else if (!existsSync(directory))
    throw new Error(
      "自動バックアップの保存先が見つかりません。ドライブの接続とKOSU_AUTO_BACKUP_DIRを確認してください。",
    );
  const destination = path.join(directory, `auto-${date}`);
  if (existsSync(destination))
    throw new Error(
      `自動バックアップの保存先に、別のものとみられる auto-${date} があります。kosuごとに別のフォルダーを指定してください。`,
    );
  // 名前をデータ保存先ごとに固定し、途中で止まったときの残りを次回に片付ける。
  const partial = path.join(
    directory,
    `.auto-partial-${createHash("sha256").update(config.dataDir).digest("hex").slice(0, 12)}`,
  );
  rmSync(partial, { recursive: true, force: true });
  try {
    await backupDatabase(config, partial, {
      extraManifest: { kind: "automatic", date },
      mode: 0o700,
    });
    renameSync(partial, destination);
  } catch (error) {
    rmSync(partial, { recursive: true, force: true });
    throw error;
  }
}

/** 直近の分と、各月の最後の1回を残す。日数ではなく個数で数える。 */
function pruneAutomaticBackups(config) {
  const backups = listAutomaticBackups(config);
  const kept = new Set(backups.slice(0, recentBackupsToKeep));
  const months = new Set();
  for (const backup of backups) {
    const month = backup.date.slice(0, 7);
    if (months.has(month) || months.size === monthsToKeep) continue;
    months.add(month);
    kept.add(backup);
  }
  for (const backup of backups)
    if (!kept.has(backup)) rmSync(backup.path, { recursive: true });
}

function writeStatus(config, status) {
  const file = path.join(config.dataDir, "backup-status.json");
  const temporary = `${file}.tmp`;
  try {
    writeFileSync(
      temporary,
      JSON.stringify(
        {
          enabled: config.automaticBackup.enabled,
          directory: config.automaticBackup.directory,
          ...status,
        },
        null,
        2,
      ) + "\n",
      { mode: 0o600 },
    );
    renameSync(temporary, file);
  } catch (error) {
    console.error(
      `自動バックアップの状態を記録できませんでした: ${describeError(error)}`,
    );
  }
}

function describeError(error) {
  // OSやSQLiteのエラーは英語の詳細を含むため、コードだけを伝える。
  return error.code
    ? `ファイルの読み書きに失敗しました（${error.code}）。保存先の空き容量と権限を確認してください。`
    : error.message;
}

/** 今日の分がなければ作り、古いものを整理して、画面に出す状態を記録する。 */
export async function runAutomaticBackup(config, now = new Date()) {
  const previous = readJson(path.join(config.dataDir, "backup-status.json"));
  try {
    const date = readWorkspaceDate(config, now);
    if (
      date !== null &&
      !listAutomaticBackups(config).some((backup) => backup.date === date)
    ) {
      await createAutomaticBackup(config, date);
      console.log(`自動バックアップを検証しました: ${date}`);
      try {
        pruneAutomaticBackups(config);
      } catch (error) {
        console.error(
          `古い自動バックアップを整理できませんでした: ${describeError(error)}`,
        );
      }
    }
    const backups = listAutomaticBackups(config);
    writeStatus(config, {
      retained: backups.length,
      lastSuccessAt: backups[0]?.createdAt ?? null,
      lastFailure: null,
    });
  } catch (error) {
    const message = describeError(error);
    console.error(`自動バックアップに失敗しました: ${message}`);
    writeStatus(config, {
      retained: previous?.retained ?? 0,
      lastSuccessAt: previous?.lastSuccessAt ?? null,
      lastFailure: { at: now.toISOString(), message },
    });
  }
}

/** サーバーとは別のプロセスで動かし、検証の間も画面の応答を止めない。 */
export function startAutomaticBackups(config, intervalMs = checkIntervalMs) {
  if (!config.automaticBackup.enabled) {
    writeStatus(config, {
      retained: 0,
      lastSuccessAt: null,
      lastFailure: null,
    });
    return () => {};
  }
  let isRunning = false;
  const check = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await runAutomaticBackup(config);
    } finally {
      isRunning = false;
    }
  };
  void check();
  const timer = setInterval(check, intervalMs);
  return () => clearInterval(timer);
}
