import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type RateLimitBucket =
  | "login"
  | "register"
  | "forgot-password"
  | "change-password"
  | "delete-account"
  | "resend-verification"
  | "change-email"
  | "redeem-code"
  | "payment-proof"
  | "create-session"
  | "player"
  | "report"
  | "faculty-interest"
  | "report-thanks"
  | "import"
  | "comment"
  | "comment-vote"
  | "comment-report"
  | "profile";

type Window = Parameters<typeof Ratelimit.slidingWindow>[1];

const DEFAULT_LIMIT: { limit: number; window: Window } = { limit: 5, window: "15 m" };
// Buckets that are normal to use often (not a guessing guard)
const LIMITS: Partial<Record<RateLimitBucket, { limit: number; window: Window }>> = {
  "create-session": { limit: 30, window: "1 h" },
  // Every player write (answers, drafts, flags, position…): stops scripts, never a real student
  player: { limit: 1200, window: "1 h" },
  report: { limit: 10, window: "1 h" },
  // "Me prévenir" on the faculty picker, per IP
  "faculty-interest": { limit: 5, window: "1 h" },
  // "Merci, la question que tu as signalée a été corrigée" (reports inbox G3), per student
  "report-thanks": { limit: 3, window: "1 d" },
  // Saved imports of a sub admin (workspace part 4), per user; admins aren't limited
  import: { limit: 10, window: "1 d" },
  // Comments under questions (comments part 1), per student
  comment: { limit: 10, window: "1 h" },
  "comment-vote": { limit: 200, window: "1 h" },
  // "Signaler" a comment (comments part 2: DAILY_ALERTS), per student
  "comment-report": { limit: 20, window: "1 d" },
  // Profile saves and photo uploads (comments part 6), per user
  profile: { limit: 20, window: "1 h" },
  // "Changer d'email" before the address is confirmed, per user
  "change-email": { limit: 3, window: "1 h" },
};

const configured = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

const limiters = new Map<RateLimitBucket, Ratelimit>();
let warned = false;

function limiterFor(bucket: RateLimitBucket): Ratelimit {
  let limiter = limiters.get(bucket);
  if (!limiter) {
    const { limit, window } = LIMITS[bucket] ?? DEFAULT_LIMIT;
    limiter = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(limit, window),
      prefix: `tq:rl:${bucket}`,
    });
    limiters.set(bucket, limiter);
  }
  return limiter;
}

/**
 * 5 attempts per 15 minutes per key by default (see LIMITS for the exceptions). Returns true when allowed.
 * Without Upstash configured it allows everything and warns once.
 */
export async function rateLimit(bucket: RateLimitBucket, key: string): Promise<boolean> {
  if (!configured) {
    if (!warned) {
      console.warn("[rate-limit] UPSTASH_REDIS_REST_URL / _TOKEN not set: rate limiting is disabled.");
      warned = true;
    }
    return true;
  }
  const { success } = await limiterFor(bucket).limit(key.toLowerCase());
  return success;
}

/**
 * A short lock (Redis SET NX with expiry): one run at a time of a long admin task.
 * Returns a release function, or null when someone holds it. Without Upstash it always
 * succeeds (dev): the services must stay safe to run twice anyway.
 */
export async function acquireLock(name: string, seconds: number): Promise<(() => Promise<void>) | null> {
  if (!configured) return async () => undefined;
  const redis = Redis.fromEnv();
  const key = `tq:lock:${name}`;
  const ok = await redis.set(key, "1", { nx: true, ex: seconds });
  return ok ? async () => void (await redis.del(key)) : null;
}

/** Client IP from the proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
