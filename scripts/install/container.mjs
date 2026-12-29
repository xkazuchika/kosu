import path from "node:path";
import {
  projectRoot,
  resolveAutomaticBackup,
  resolvePublicHost,
} from "./common.mjs";
import { runServer } from "./start.mjs";

/** コンテナの起動処理。設定は環境変数から読み、待ち受けアドレスは制限しない。 */
export function loadContainerConfiguration(
  env = process.env,
  root = projectRoot,
) {
  const dataDir = path.resolve(root, env.KOSU_DATA_DIR?.trim() || "data");
  // 誤った公開URLは、データベースの移行を始める前に知らせる。
  resolvePublicHost(env);
  return {
    root,
    dataDir,
    databasePath: path.join(dataDir, "kosu.sqlite"),
    port: Number(env.PORT || "3000"),
    automaticBackup: resolveAutomaticBackup(env, root, dataDir),
    env,
  };
}

if (import.meta.main) {
  try {
    // 小さなサーバーでは初回の読み込みに時間がかかるため、直接起動より長く待つ。
    process.exitCode =
      (await runServer(loadContainerConfiguration(), {
        healthTimeoutMs: 120_000,
      })) ?? 1;
  } catch (error) {
    console.error(`起動を中断しました: ${error.message}`);
    process.exitCode = 1;
  }
}
