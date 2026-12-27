// @vitest-environment node
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  createDatabaseConnection,
  runMigrations,
} from "../../app/db/client.ts";
import { projectRoot } from "../../scripts/install/common.mjs";

// 本物のビルドの代わりに、/health に答えるだけのサーバーを同じ起動処理で動かす。
const fakeServer = `
const server = require("node:http").createServer((request, response) => {
  if (request.url === "/exit") process.exit(7);
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify({ status: "ok", database: true }));
});
server.listen(process.env.PORT, "127.0.0.1");
process.once("SIGTERM", () => { console.log("server stopping"); server.close(); });
`;

let root;
let child;
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kosu-server-startup-"));
  const write = (file, content) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };
  write(
    "package.json",
    JSON.stringify({
      version: "0.0.0",
      scripts: { "db:migrate": "node migrate.cjs" },
    }),
  );
  write("migrate.cjs", 'console.log("migrated")');
  write("node_modules/@react-router/serve/bin.cjs", fakeServer);
  write("build/server/index.js", "");
  write(
    "run.mjs",
    `
import { loadContainerConfiguration } from ${JSON.stringify(pathToFileURL(path.join(projectRoot, "scripts/install/container.mjs")).href)};
import { runServer } from ${JSON.stringify(pathToFileURL(path.join(projectRoot, "scripts/install/start.mjs")).href)};
const config = loadContainerConfiguration(process.env, ${JSON.stringify(root)});
process.exitCode = (await runServer(config, { onReady: () => console.log("ready") })) ?? 1;
`,
  );
  const connection = createDatabaseConnection(
    path.join(root, "data/kosu.sqlite"),
  );
  runMigrations(connection);
  connection.sqlite
    .prepare(
      "INSERT INTO workspace_settings (id, display_name, default_timezone) VALUES ('default', '起動確認', 'Asia/Tokyo')",
    )
    .run();
  connection.sqlite.close();
});
afterEach(() => {
  if (child?.exitCode === null) child.kill("SIGKILL");
  rmSync(root, { recursive: true, force: true });
});

async function start(env = {}) {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  child = spawn(process.execPath, [path.join(root, "run.mjs")], {
    env: { ...process.env, PORT: String(port), KOSU_DATA_DIR: "data", ...env },
  });
  const run = { output: "", url: `http://127.0.0.1:${port}` };
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => (run.output += chunk));
  run.exited = new Promise((resolve) =>
    child.once("close", (code) => resolve(code)),
  );
  await vi.waitFor(() => expect(run.output).toContain("ready"), 10_000);
  return run;
}
function readStatus() {
  return JSON.parse(
    readFileSync(path.join(root, "data/backup-status.json"), "utf8"),
  );
}

test("migrates, serves, and passes a stop request to the server", async () => {
  const run = await start({ KOSU_AUTO_BACKUP: "off" });
  expect(run.output.indexOf("migrated")).toBeLessThan(
    run.output.indexOf("ready"),
  );
  await vi.waitFor(() => expect(readStatus().enabled).toBe(false));
  child.kill("SIGTERM");
  expect(await run.exited).toBe(0);
  expect(run.output).toContain("server stopping");
});

test("ends with the server's exit code", async () => {
  const run = await start({ KOSU_AUTO_BACKUP: "off" });
  await fetch(`${run.url}/exit`).catch(() => {});
  expect(await run.exited).toBe(7);
});

test("keeps serving when the backup destination cannot be used", async () => {
  const run = await start({ KOSU_AUTO_BACKUP_DIR: "missing-drive" });
  await vi.waitFor(() =>
    expect(readStatus().lastFailure.message).toContain("見つかりません"),
  );
  expect((await fetch(run.url)).status).toBe(200);
  expect(existsSync(path.join(root, "missing-drive"))).toBe(false);
  child.kill("SIGTERM");
  expect(await run.exited).toBe(0);
});
