// @vitest-environment node
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createDatabaseConnection,
  runMigrations,
} from "../../app/db/client.ts";
import {
  runAutomaticBackup,
  startAutomaticBackups,
} from "../../scripts/install/automatic-backup.mjs";
import {
  backupDatabase,
  restoreDatabase,
} from "../../scripts/install/backup.mjs";
import {
  loadConfiguration,
  projectRoot,
} from "../../scripts/install/common.mjs";
import { loadContainerConfiguration } from "../../scripts/install/container.mjs";

let base;
let output;
beforeEach(() => {
  base = mkdtempSync(path.join(os.tmpdir(), "kosu-automatic-backup-"));
  output = [];
  for (const method of ["log", "error"])
    vi.spyOn(console, method).mockImplementation((line) => output.push(line));
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(base, { recursive: true, force: true });
});

function configure(env = {}) {
  const config = loadConfiguration({ root: base, env, create: true });
  return { ...config, root: projectRoot };
}
function migrate(config, { withWorkspace = true } = {}) {
  const connection = createDatabaseConnection(config.databasePath);
  runMigrations(connection);
  if (withWorkspace) addWorkspace(connection.sqlite);
  connection.sqlite.close();
}
function addWorkspace(sqlite) {
  sqlite
    .prepare(
      "INSERT INTO workspace_settings (id, display_name, default_timezone) VALUES ('default', '保存データ', 'Asia/Tokyo')",
    )
    .run();
}
function names(config) {
  const { directory } = config.automaticBackup;
  return existsSync(directory) ? readdirSync(directory).sort() : [];
}
function status(config) {
  return JSON.parse(
    readFileSync(path.join(config.dataDir, "backup-status.json"), "utf8"),
  );
}
/** 日付だけが違う自動バックアップを、本物の複製から用意する。 */
function copyBackup(config, from, date, changes = {}) {
  const target = path.join(config.automaticBackup.directory, `auto-${date}`);
  cpSync(path.join(config.automaticBackup.directory, from), target, {
    recursive: true,
  });
  const file = path.join(target, "manifest.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(
    file,
    JSON.stringify({
      ...manifest,
      date,
      createdAt: `${date}T01:00:00.000Z`,
      ...changes,
    }),
  );
  return target;
}
function dates(from, count) {
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(`${from}T00:00:00Z`) + index * 86_400_000)
      .toISOString()
      .slice(0, 10),
  );
}

describe("automatic backup creation", () => {
  test("creates one restorable backup per workspace date", async () => {
    const config = configure();
    migrate(config);

    await runAutomaticBackup(config, new Date("2026-12-25T14:00:00Z"));
    await runAutomaticBackup(config, new Date("2026-12-25T14:59:00Z"));
    expect(names(config)).toEqual(["auto-2026-12-25"]);

    // UTCではまだ25日でも、東京では26日になっている。
    await runAutomaticBackup(config, new Date("2026-12-25T15:00:00Z"));
    expect(names(config)).toEqual(["auto-2026-12-25", "auto-2026-12-26"]);
    expect(status(config)).toMatchObject({
      enabled: true,
      directory: config.automaticBackup.directory,
      retained: 2,
      lastFailure: null,
    });
    expect(status(config).lastSuccessAt).toMatch(/Z$/);

    const restored = restoreDatabase(
      config,
      path.join(config.automaticBackup.directory, "auto-2026-12-26"),
      path.join(base, "restored"),
    );
    const db = new Database(path.join(restored, "kosu.sqlite"));
    try {
      expect(
        db.prepare("SELECT display_name FROM workspace_settings").get(),
      ).toEqual({ display_name: "保存データ" });
    } finally {
      db.close();
    }
  });

  test.skipIf(process.platform === "win32")(
    "keeps the backup folder readable only by its owner",
    async () => {
      const config = configure();
      migrate(config);
      await runAutomaticBackup(config, new Date("2026-12-25T01:00:00Z"));
      const { directory } = config.automaticBackup;
      for (const folder of [directory, path.join(directory, names(config)[0])])
        expect(statSync(folder).mode & 0o777).toBe(0o700);
    },
  );

  test("does nothing before the database or the workspace exists", async () => {
    const config = configure();
    mkdirSync(config.dataDir);
    await runAutomaticBackup(config);
    migrate(config, { withWorkspace: false });
    await runAutomaticBackup(config);
    expect(names(config)).toEqual([]);
    expect(status(config)).toMatchObject({
      enabled: true,
      retained: 0,
      lastSuccessAt: null,
      lastFailure: null,
    });
  });

  test("ignores and cleans up output left by an interrupted backup", async () => {
    const config = configure();
    migrate(config);
    const { directory } = config.automaticBackup;
    // 検証で止まると、作業用フォルダーは残らず、作成済みとも数えない。
    const connection = createDatabaseConnection(config.databasePath);
    connection.sqlite.pragma("foreign_keys = OFF");
    connection.sqlite
      .prepare(
        "INSERT INTO sessions (id, member_id, expires_at) VALUES ('orphan', 'missing', '2099-01-01')",
      )
      .run();
    await runAutomaticBackup(config, new Date("2026-12-25T01:00:00Z"));
    expect(names(config)).toEqual([]);
    expect(status(config).lastFailure.message).toContain("整合性検査");

    connection.sqlite.prepare("DELETE FROM sessions").run();
    connection.sqlite.close();
    await runAutomaticBackup(config, new Date("2026-12-25T01:00:00Z"));
    const [created] = names(config);

    // 強制終了で残った作業用フォルダーは、同じ名前で作り直すときに片付ける。
    const mkdir = path.join(directory, created);
    rmSync(mkdir, { recursive: true });
    const partial = path.join(directory, await partialName(config));
    mkdirSync(partial);
    writeFileSync(path.join(partial, "kosu.sqlite"), "途中");
    await runAutomaticBackup(config, new Date("2026-12-25T02:00:00Z"));
    expect(names(config)).toEqual(["auto-2026-12-25"]);
  });

  async function partialName(config) {
    const { createHash } = await import("node:crypto");
    return `.auto-partial-${createHash("sha256").update(config.dataDir).digest("hex").slice(0, 12)}`;
  }
});

describe("automatic backup retention", () => {
  test("keeps the 14 most recent and the last of each of 12 months", async () => {
    const config = configure();
    migrate(config);
    await runAutomaticBackup(config, new Date("2025-10-01T01:00:00Z"));
    for (const date of dates("2025-10-02", 450))
      copyBackup(config, "auto-2025-10-01", date);
    expect(names(config).at(-1)).toBe("auto-2026-12-25");

    await runAutomaticBackup(config, new Date("2026-12-26T01:00:00Z"));

    expect(names(config)).toEqual([
      "auto-2026-01-31",
      "auto-2026-02-28",
      "auto-2026-03-31",
      "auto-2026-04-30",
      "auto-2026-05-31",
      "auto-2026-06-30",
      "auto-2026-07-31",
      "auto-2026-08-31",
      "auto-2026-09-30",
      "auto-2026-10-31",
      "auto-2026-11-30",
      ...dates("2026-12-13", 14).map((date) => `auto-${date}`),
    ]);
    expect(status(config).retained).toBe(25);
  });

  test("keeps recent backups after the application was stopped for months", async () => {
    const config = configure();
    migrate(config);
    await runAutomaticBackup(config, new Date("2026-03-01T01:00:00Z"));
    for (const date of dates("2026-03-02", 9))
      copyBackup(config, "auto-2026-03-01", date);
    await runAutomaticBackup(config, new Date("2026-12-26T01:00:00Z"));
    expect(names(config)).toHaveLength(11);
  });

  test("never deletes what is not an automatic backup of the same data", async () => {
    const config = configure();
    migrate(config);
    await runAutomaticBackup(config, new Date("2026-12-01T01:00:00Z"));
    for (const date of dates("2026-12-02", 24))
      copyBackup(config, "auto-2026-12-01", date);
    const { directory } = config.automaticBackup;
    // どれも、自動バックアップなら整理の対象になる古い日付にする。
    copyBackup(config, "auto-2026-12-01", "2024-01-01", {
      sourceDataDir: "/別のkosu/data",
    });
    copyBackup(config, "auto-2026-12-01", "2024-01-02", { kind: undefined });
    writeFileSync(
      path.join(
        copyBackup(config, "auto-2026-12-01", "2024-01-03"),
        "manifest.json",
      ),
      "壊れたmanifest",
    );
    await backupDatabase(config, path.join(directory, "pre-update-1"));
    writeFileSync(path.join(directory, "メモ.txt"), "keep");
    cpSync(
      path.join(directory, "auto-2026-12-01"),
      path.join(directory, "auto-2024-01-04のコピー"),
      { recursive: true },
    );
    const outside = path.join(base, "outside");
    cpSync(path.join(directory, "auto-2026-12-01"), outside, {
      recursive: true,
    });
    symlinkSync(outside, path.join(directory, "auto-2024-01-05"), "junction");

    await runAutomaticBackup(config, new Date("2026-12-26T01:00:00Z"));

    expect(names(config)).toEqual(
      [
        "auto-2024-01-01",
        "auto-2024-01-02",
        "auto-2024-01-03",
        "auto-2024-01-04のコピー",
        "auto-2024-01-05",
        ...dates("2026-12-13", 14).map((date) => `auto-${date}`),
        "pre-update-1",
        "メモ.txt",
      ].sort(),
    );
    expect(existsSync(path.join(outside, "kosu.sqlite"))).toBe(true);
  });
});

describe("automatic backup failure", () => {
  test("keeps existing backups, records the reason, and retries", async () => {
    const drive = path.join(base, "外付け ドライブ");
    mkdirSync(drive);
    const config = configure({ KOSU_AUTO_BACKUP_DIR: drive });
    migrate(config);
    await runAutomaticBackup(config, new Date("2026-12-24T01:00:00Z"));
    const { lastSuccessAt } = status(config);

    // ドライブが外れた状態。代わりのフォルダーを作らず、最後の成功を保つ。
    cpSync(drive, `${drive}-外した`, { recursive: true });
    rmSync(drive, { recursive: true });
    await runAutomaticBackup(config, new Date("2026-12-25T01:00:00Z"));
    expect(existsSync(drive)).toBe(false);
    expect(status(config)).toMatchObject({ retained: 1, lastSuccessAt });
    expect(status(config).lastFailure).toEqual({
      at: "2026-12-25T01:00:00.000Z",
      message: expect.stringContaining("保存先が見つかりません"),
    });

    cpSync(`${drive}-外した`, drive, { recursive: true });
    await runAutomaticBackup(config, new Date("2026-12-25T02:00:00Z"));
    expect(names(config)).toEqual(["auto-2026-12-24", "auto-2026-12-25"]);
    expect(status(config).lastFailure).toBeNull();
    expect(output.join("\n")).not.toContain(config.env.KOSU_SESSION_SECRET);
  });

  test("does not replace another installation's backup of the same date", async () => {
    const config = configure();
    migrate(config);
    const other = path.join(
      config.automaticBackup.directory,
      "auto-2026-12-25",
    );
    mkdirSync(other, { recursive: true });
    writeFileSync(path.join(other, "keep"), "keep");
    await runAutomaticBackup(config, new Date("2026-12-25T01:00:00Z"));
    expect(readdirSync(other)).toEqual(["keep"]);
    expect(status(config).lastFailure.message).toContain("別のフォルダー");
  });
});

describe("automatic backup schedule", () => {
  test("checks at startup and again at each interval until stopped", async () => {
    const drive = path.join(base, "drive");
    const config = configure({ KOSU_AUTO_BACKUP_DIR: drive });
    migrate(config);
    const stop = startAutomaticBackups(config, 20);
    try {
      await vi.waitFor(() => expect(status(config).lastFailure).not.toBeNull());
      mkdirSync(drive);
      await vi.waitFor(() => expect(status(config).retained).toBe(1));
    } finally {
      stop();
    }
  });

  test("creates and deletes nothing when turned off", async () => {
    const enabled = configure();
    migrate(enabled);
    await runAutomaticBackup(enabled, new Date("2026-12-25T01:00:00Z"));
    const config = configure({ KOSU_AUTO_BACKUP: "off" });
    const stop = startAutomaticBackups(config, 5);
    await new Promise((resolve) => setTimeout(resolve, 50));
    stop();
    expect(names(config)).toEqual(["auto-2026-12-25"]);
    expect(status(config).enabled).toBe(false);
  });
});

describe("automatic backup configuration", () => {
  test("defaults to on inside the data directory", () => {
    const config = configure({
      KOSU_AUTO_BACKUP: "",
      KOSU_AUTO_BACKUP_DIR: "",
    });
    expect(config.automaticBackup).toEqual({
      enabled: true,
      directory: path.join(config.dataDir, "backups", "automatic"),
      canCreateDirectory: true,
    });
    expect(readFileSync(config.configPath, "utf8")).not.toContain("BACKUP");
  });

  test("keeps values supplied at the first preparation", () => {
    const directory = path.join(base, "保存 先");
    configure({ KOSU_AUTO_BACKUP: "OFF", KOSU_AUTO_BACKUP_DIR: directory });
    expect(configure().automaticBackup).toEqual({
      enabled: false,
      directory,
      canCreateDirectory: false,
    });
  });

  test("rejects an unknown value for both startup paths", () => {
    const env = { KOSU_AUTO_BACKUP: "daily" };
    for (const load of [configure, loadContainerConfiguration])
      expect(() => load(env)).toThrow(
        "KOSU_AUTO_BACKUPにはonまたはoffを指定してください。",
      );
    expect(existsSync(path.join(base, ".env"))).toBe(false);
  });

  test("container configuration reads the environment without a loopback limit", () => {
    const dataDir = path.join(base, "data");
    const env = { KOSU_DATA_DIR: dataDir, HOST: "0.0.0.0", PORT: "8080" };
    expect(loadContainerConfiguration(env)).toMatchObject({
      dataDir,
      databasePath: path.join(dataDir, "kosu.sqlite"),
      port: 8080,
      env,
    });
  });
});
