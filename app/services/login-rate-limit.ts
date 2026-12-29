import { createHash } from "node:crypto";

const DEFAULT_MAX_FAILURES = 10;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

type AttemptRecord = {
  count: number;
  resetAt: number;
};

// 接続元のアドレスは送信側が偽れるため、メールアドレスごとに数える。
const attemptsByAccount = new Map<string, AttemptRecord>();

function toAccountKey(email: string) {
  // 長い入力をそのまま保持しないよう、固定長にして持つ。
  return createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("base64");
}

function resolveMaxFailures() {
  const parsed = Number(process.env.KOSU_LOGIN_RATE_LIMIT_MAX);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_FAILURES;
}

function resolveWindowMs() {
  const parsed = Number(process.env.KOSU_LOGIN_RATE_LIMIT_WINDOW_MS);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_WINDOW_MS;
}

/**
 * ログインの試行を1回数える。上限に達していれば false を返す。
 * 同時に送られた試行も上限で止まるよう、パスワードを照合する前に呼ぶ。
 */
export function reserveLoginAttempt(email: string) {
  pruneExpiredAttempts();

  const key = toAccountKey(email);
  const record = attemptsByAccount.get(key);

  if (!record) {
    attemptsByAccount.set(key, {
      count: 1,
      resetAt: Date.now() + resolveWindowMs(),
    });
    return true;
  }

  if (record.count >= resolveMaxFailures()) {
    return false;
  }

  record.count += 1;
  return true;
}

/** ログインに成功したアカウントの記録を消す。 */
export function clearLoginAttempts(email: string) {
  attemptsByAccount.delete(toAccountKey(email));
}

export function resetLoginRateLimiter() {
  attemptsByAccount.clear();
}

function pruneExpiredAttempts() {
  const now = Date.now();

  for (const [key, record] of attemptsByAccount) {
    if (record.resetAt <= now) {
      attemptsByAccount.delete(key);
    }
  }
}
