// @vitest-environment node

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { loader as dashboardLoader } from "../../app/routes/dashboard";
import { loader as healthLoader } from "../../app/routes/health";
import { loader as settingsLoader } from "../../app/routes/settings";
import {
  buildContext,
  setupAndLogin,
  type RouteLoaderHandler,
} from "./helpers";

const now = new Date("2026-12-25T03:00:00.000Z");
const healthy = {
  enabled: true,
  directory: "/data/backups/automatic",
  retained: 3,
  lastSuccessAt: "2026-12-24T22:00:00.000Z",
  lastFailure: null,
};

let dataDir: string;
let originalDataDir: string | undefined;

beforeEach(() => {
  originalDataDir = process.env.KOSU_DATA_DIR;
  dataDir = mkdtempSync(path.join(os.tmpdir(), "kosu-backup-status-"));
  mkdirSync(dataDir, { recursive: true });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});

afterEach(() => {
  vi.useRealTimers();
  if (originalDataDir === undefined) delete process.env.KOSU_DATA_DIR;
  else process.env.KOSU_DATA_DIR = originalDataDir;
  rmSync(dataDir, { recursive: true, force: true });
});

function writeStatus(status: unknown) {
  writeFileSync(
    path.join(dataDir, "backup-status.json"),
    typeof status === "string" ? status : JSON.stringify(status),
  );
}

async function load(loader: unknown, cookie: string) {
  return (loader as RouteLoaderHandler)({
    request: new Request("http://localhost/", { headers: { Cookie: cookie } }),
    params: {},
    context: buildContext(),
  });
}

describe("settings", () => {
  test("shows administrators the recorded backup status", async () => {
    const cookie = await setupAndLogin(dataDir, "password123");
    const failed = {
      ...healthy,
      lastSuccessAt: "2026-12-22T01:00:00.000Z",
      lastFailure: { at: "2026-12-25T02:00:00.000Z", message: "失敗の理由" },
    };
    for (const [status, isBackupOverdue] of [
      [healthy, false],
      [failed, true],
      [{ ...failed, enabled: false }, false],
    ] as const) {
      writeStatus(status);
      expect(await load(settingsLoader, cookie)).toMatchObject({
        backupStatus: status,
        isBackupOverdue,
        timeZone: "Asia/Tokyo",
      });
    }
  });

  test("reports no status when it is missing or unreadable", async () => {
    const cookie = await setupAndLogin(dataDir, "password123");
    const expected = { backupStatus: null, isBackupOverdue: false };
    expect(await load(settingsLoader, cookie)).toMatchObject(expected);
    for (const status of [
      "{",
      "null",
      { enabled: true },
      { ...healthy, lastSuccessAt: "日時ではない" },
      { ...healthy, lastFailure: { at: "", message: "" } },
    ]) {
      writeStatus(status);
      expect(await load(settingsLoader, cookie)).toMatchObject(expected);
    }
  });

  test("is not available to members", async () => {
    const cookie = await setupAndLogin(dataDir, "password123", "member");
    writeStatus(healthy);
    await expect(load(settingsLoader, cookie)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("dashboard warning", () => {
  test.each([
    ["2026-12-23T03:00:00.000Z", null],
    ["2026-12-23T02:59:59.000Z", { lastSuccessAt: "2026-12-23T02:59:59.000Z" }],
  ])("treats a last success at %s as %j", async (lastSuccessAt, expected) => {
    const cookie = await setupAndLogin(dataDir, "password123");
    writeStatus({ ...healthy, lastSuccessAt });
    expect(await load(dashboardLoader, cookie)).toMatchObject({
      overdueBackup: expected,
    });
  });

  test("allows 48 hours after setup before the first backup", async () => {
    // ワークスペースの作成日時はDBが付けるため、実際の現在時刻を基準にする。
    vi.useRealTimers();
    const cookie = await setupAndLogin(dataDir, "password123");
    writeStatus({ ...healthy, retained: 0, lastSuccessAt: null });
    expect(await load(dashboardLoader, cookie)).toMatchObject({
      overdueBackup: null,
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 49 * 60 * 60 * 1000);
    expect(await load(dashboardLoader, cookie)).toMatchObject({
      overdueBackup: { lastSuccessAt: null },
    });
  });

  test("stays silent when backups are off or not supported", async () => {
    const cookie = await setupAndLogin(dataDir, "password123");
    expect(await load(dashboardLoader, cookie)).toMatchObject({
      overdueBackup: null,
    });
    writeStatus({
      ...healthy,
      enabled: false,
      lastSuccessAt: "2026-01-01T00:00:00.000Z",
    });
    expect(await load(dashboardLoader, cookie)).toMatchObject({
      overdueBackup: null,
    });
  });

  test("exposes nothing to members or the health endpoint", async () => {
    const cookie = await setupAndLogin(dataDir, "password123", "member");
    writeStatus({ ...healthy, lastSuccessAt: "2026-01-01T00:00:00.000Z" });
    expect(await load(dashboardLoader, cookie)).toMatchObject({
      overdueBackup: null,
    });
    const health = await (healthLoader as unknown as () => Response)();
    expect(await health.json()).toEqual({ status: "ok", database: true });
  });
});
