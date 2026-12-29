// @vitest-environment node

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  clearLoginAttempts,
  reserveLoginAttempt,
  resetLoginRateLimiter,
} from "../../app/services/login-rate-limit";

beforeEach(() => {
  resetLoginRateLimiter();
  vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_MAX", undefined);
  vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_WINDOW_MS", undefined);
});

afterEach(() => {
  resetLoginRateLimiter();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function attempt(email: string, times: number) {
  return Array.from({ length: times }, () => reserveLoginAttempt(email));
}

describe("login rate limiter", () => {
  test("allows ten attempts by default and rejects the next one", () => {
    expect(attempt("a@example.com", 11)).toEqual([
      ...Array.from({ length: 10 }, () => true),
      false,
    ]);
  });

  test("uses the configured limit", () => {
    vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_MAX", "2");

    expect(attempt("a@example.com", 3)).toEqual([true, true, false]);
  });

  test("counts each account separately", () => {
    vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_MAX", "1");
    attempt("a@example.com", 2);

    expect(reserveLoginAttempt("b@example.com")).toBe(true);
  });

  test("treats case and surrounding spaces as the same account", () => {
    vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_MAX", "1");
    attempt("a@example.com", 1);

    expect(reserveLoginAttempt(" A@Example.com ")).toBe(false);
  });

  test("starts over after a successful sign-in", () => {
    vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_MAX", "2");
    attempt("a@example.com", 2);
    clearLoginAttempts("A@example.com");

    expect(attempt("a@example.com", 3)).toEqual([true, true, false]);
  });

  test("accepts attempts again once the window passes, even if retried meanwhile", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("KOSU_LOGIN_RATE_LIMIT_MAX", "1");
    attempt("a@example.com", 1);

    vi.advanceTimersByTime(14 * 60 * 1000);
    expect(reserveLoginAttempt("a@example.com")).toBe(false);

    vi.advanceTimersByTime(60 * 1000);
    expect(reserveLoginAttempt("a@example.com")).toBe(true);
  });
});
