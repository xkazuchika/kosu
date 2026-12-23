import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";

/** 管理者がログインできなくなったときに、サーバー上で仮パスワードへ置き換える。 */
export async function resetAdministratorPassword(config, email) {
  if (!existsSync(config.databasePath))
    throw new Error(
      "データベースがありません。設定ファイルとデータ保存先を確認してください。",
    );
  const password = randomBytes(12).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 10);
  const db = new Database(config.databasePath, { fileMustExist: true });
  try {
    db.pragma("busy_timeout = 5000");
    db.pragma("foreign_keys = ON");
    db.transaction(() => {
      const administrators = db
        .prepare(
          "SELECT id, email FROM members WHERE role = 'admin' AND is_active = 1 ORDER BY email",
        )
        .all();
      const target = administrators.find((member) => member.email === email);
      if (!target) {
        const emails = administrators.map((member) => member.email).join("、");
        throw new Error(
          `--email に有効な管理者のメールアドレスを指定してください。有効な管理者: ${emails || "なし"}`,
        );
      }
      db.prepare(
        "UPDATE members SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).run(passwordHash, target.id);
      db.prepare("DELETE FROM sessions WHERE member_id = ?").run(target.id);
    }).immediate();
  } finally {
    db.close();
  }
  return password;
}
