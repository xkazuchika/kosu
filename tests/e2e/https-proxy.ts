import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";

import { expect, type Browser } from "@playwright/test";

/** E2Eのサーバーに KOSU_PUBLIC_URL として渡すURL。 */
export const publicUrl = "https://localhost:5443";

function createCertificate() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "kosu-e2e-tls-"));
  const key = path.join(directory, "key.pem");
  const cert = path.join(directory, "cert.pem");
  try {
    execFileSync(
      "openssl",
      [
        ...["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1"],
        ...["-subj", "/CN=localhost", "-keyout", key, "-out", cert],
      ],
      { stdio: "ignore" },
    );
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** HTTPSを終端し、nginxの既定と同じくHostを転送先に書き換えるプロキシ。 */
async function startProxy(target: URL) {
  const server = https.createServer(createCertificate(), (request, response) =>
    request.pipe(
      http
        .request(
          new URL(request.url ?? "/", target),
          {
            method: request.method,
            headers: {
              ...request.headers,
              host: target.host,
              "x-forwarded-proto": "https",
            },
          },
          (upstream) => {
            response.writeHead(upstream.statusCode ?? 502, upstream.headers);
            upstream.pipe(response);
          },
        )
        .on("error", () => response.destroy()),
    ),
  );
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(new URL(publicUrl).port), "127.0.0.1", resolve);
  });
  return server;
}

export async function verifyHttpsProxyAccess(
  browser: Browser,
  baseURL: string,
  account: { email: string; password: string },
) {
  const proxy = await startProxy(new URL(baseURL));
  const context = await browser.newContext({
    baseURL: publicUrl,
    ignoreHTTPSErrors: true,
  });
  try {
    const page = await context.newPage();
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill(account.email);
    await page.getByLabel("パスワード").fill(account.password);
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page).toHaveURL(`${publicUrl}/dashboard`);

    await page.goto("/profile");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page).toHaveURL(`${publicUrl}/dashboard`);

    // 公開URL以外のサイトからの送信は、プロキシ越しでも拒否する。
    const rejected = await context.request.post("/login", {
      form: account,
      headers: { Origin: "https://other.example" },
    });
    expect(rejected.status()).toBe(400);

    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL(`${publicUrl}/login`);
  } finally {
    await context.close();
    proxy.close();
    proxy.closeAllConnections();
  }
}
