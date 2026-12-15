import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  combineResults,
  emailKey,
  ipEmailKey,
  ipKey,
  minutesFromCode,
  minutesUntil,
  rateLimitedCode,
  retryMessage,
} from "@/lib/rate-limit";

const limit = vi.fn();
const set = vi.fn();

vi.mock("@upstash/ratelimit", () => {
  class Ratelimit {
    static slidingWindow = () => ({});
    limit = limit;
  }
  return { Ratelimit };
});
vi.mock("@upstash/redis", () => ({
  Redis: { fromEnv: () => ({ set, del: vi.fn(async () => 1) }) },
}));

describe("rate-limit helpers", () => {
  it("rounds the wait up to whole minutes, at least 1", () => {
    const now = 1_000_000;
    expect(minutesUntil(now + 61_000, now)).toBe(2);
    expect(minutesUntil(now + 60_000, now)).toBe(1);
    expect(minutesUntil(now - 5_000, now)).toBe(1);
    expect(retryMessage(now + 30_000, now)).toBe("Trop de tentatives. Réessaie dans 1 minute.");
    expect(retryMessage(now + 14 * 60_000 + 1, now)).toBe("Trop de tentatives. Réessaie dans 15 minutes.");
  });

  it("builds keys from the trimmed, lowercased email only", () => {
    expect(emailKey("  Amine@Mail.DZ ")).toBe("email:amine@mail.dz");
    expect(ipKey("1.2.3.4")).toBe("ip:1.2.3.4");
    expect(ipEmailKey("1.2.3.4", "A@B.dz")).toBe("ip:1.2.3.4:email:a@b.dz");
  });

  it("refuses when any key is over, with the latest reset", () => {
    expect(combineResults([{ success: true, remaining: 3, reset: 0 }, { success: true, remaining: 1, reset: 0 }])).toEqual({
      success: true,
      remaining: 1,
      reset: 0,
    });
    const refused = combineResults([
      { success: true, remaining: 2, reset: 0 },
      { success: false, remaining: 0, reset: 100 },
      { success: false, remaining: 0, reset: 300 },
    ]);
    expect(refused).toEqual({ success: false, remaining: 0, reset: 300 });
  });

  it("carries the wait in the login error code", () => {
    expect(minutesFromCode(rateLimitedCode(7))).toBe(7);
    expect(minutesFromCode("RateLimited")).toBe(15);
    expect(minutesFromCode("credentials")).toBeNull();
    expect(minutesFromCode(undefined)).toBeNull();
  });
});

describe("server rate limiter", () => {
  beforeEach(() => {
    vi.resetModules();
    limit.mockReset();
    set.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function load(configured: boolean, nodeEnv = "development") {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", configured ? "https://example.upstash.io" : "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", configured ? "token" : "");
    vi.stubEnv("NODE_ENV", nodeEnv);
    return import("@/server/rate-limit");
  }

  it("allows and logs an error in production without Upstash (owner decision: the site keeps working)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { checkRateLimit, rateLimit } = await load(false, "production");
    expect((await checkRateLimit("login", "k")).success).toBe(true);
    expect(await rateLimit("register", "k")).toBe(true);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain("UPSTASH_REDIS_REST_URL");
  });

  it("only warns in dev without Upstash", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { checkRateLimit } = await load(false);
    expect((await checkRateLimit("login", "k")).success).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("fails open when Upstash throws, logged once per bucket without the key", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    limit.mockRejectedValue(new Error("fetch failed"));
    const { checkRateLimit, acquireLock } = await load(true);
    expect((await checkRateLimit("login", "ip:1.2.3.4:email:a@b.dz")).success).toBe(true);
    expect((await checkRateLimit("login", "ip:1.2.3.4:email:a@b.dz")).success).toBe(true);
    expect(error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(error.mock.calls)).not.toContain("a@b.dz");
    set.mockRejectedValue(new Error("fetch failed"));
    expect(await acquireLock("notify", 60)).toBeTypeOf("function");
  });

  it("refuses when one of several keys is over", async () => {
    limit.mockResolvedValueOnce({ success: true, remaining: 4, reset: 0 }).mockResolvedValueOnce({ success: false, remaining: 0, reset: 999 });
    const { checkRateLimits } = await load(true);
    expect(await checkRateLimits([["login", "a"], ["login-email", "b"]])).toEqual({ success: false, remaining: 0, reset: 999 });
  });
});
