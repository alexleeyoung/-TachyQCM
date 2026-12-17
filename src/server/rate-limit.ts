import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { ALLOWED, combineResults, type RateLimitResult } from "@/lib/rate-limit";

export type RateLimitBucket =
  | "login"
  | "login-email"
  | "register"
  | "forgot-password"
  | "forgot-password-email"
  | "reset-password"
  | "takeover"
  | "change-password"
  | "delete-account"
  | "resend-verification"
  | "change-email"
  | "redeem-code"
  | "payment-proof"
  | "create-session"
  | "session-manage"
  | "player"
  | "report"
  | "faculty-interest"
  | "report-thanks"
  | "import"
  | "comment"
  | "comment-vote"
  | "comment-report"
  | "profile"
  | "trial"
  | "trial-user";

type Window = Parameters<typeof Ratelimit.slidingWindow>[1];

const DEFAULT_LIMIT: { limit: number; window: Window } = { limit: 5, window: "15 m" };
const LIMITS: Partial<Record<RateLimitBucket, { limit: number; window: Window }>> = {
  // Auth (rate-limiting spec): login keeps the default 5 / 15 min per IP + email
  "login-email": { limit: 10, window: "1 h" }, // same email from any IP
  // Per IP: 20, not 3, because many students share one IP (university Wi-Fi, mobile carriers)
  register: { limit: 20, window: "1 h" },
  "forgot-password": { limit: 20, window: "1 h" }, // per IP (and per user for staff resends)
  "forgot-password-email": { limit: 3, window: "1 h" }, // same email from any IP, also password setup
  "reset-password": { limit: 5, window: "15 m" }, // per IP
  "resend-verification": { limit: 3, window: "15 m" }, // per IP + email
  takeover: { limit: 10, window: "15 m" }, // "Continuer ici", per user
  // Buckets that are normal to use often (not a guessing guard)
  "create-session": { limit: 30, window: "1 h" },
  // Renaming and deleting sessions of "Anciennes sessions", per user
  "session-manage": { limit: 60, window: "1 h" },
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
  // Free trial starts (T11): per IP (campus Wi-Fi shares one), and per user
  trial: { limit: 10, window: "1 d" },
  "trial-user": { limit: 5, window: "1 h" },
};

const configured = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

const limiters = new Map<RateLimitBucket, Ratelimit>();
const failedBuckets = new Set<string>();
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
 * Owner decision: the site keeps working without Upstash. Missing variables are logged once per
 * server instance, as an error in production (Vercel logs), as a warning in dev.
 */
function warnNotConfigured(): void {
  if (warned) return;
  warned = true;
  const message = "[rate-limit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not set: rate limiting is disabled.";
  if (process.env.NODE_ENV === "production") console.error(message);
  else console.warn(message);
}

/** Upstash unreachable: fail open, logged once per bucket (never the key: it holds emails and IPs). */
function logFailure(bucket: string, error: unknown): void {
  if (failedBuckets.has(bucket)) return;
  failedBuckets.add(bucket);
  console.error(`[rate-limit] Upstash call failed for "${bucket}", allowing requests.`, error instanceof Error ? error.message : error);
}

/** One key of one bucket (5 per 15 minutes by default, see LIMITS). */
export async function checkRateLimit(bucket: RateLimitBucket, key: string): Promise<RateLimitResult> {
  if (!configured) {
    warnNotConfigured();
    return ALLOWED;
  }
  try {
    const { success, remaining, reset } = await limiterFor(bucket).limit(key.toLowerCase());
    return { success, remaining, reset };
  } catch (error) {
    logFailure(bucket, error);
    return ALLOWED;
  }
}

/** Several keys for one request (IP, email, user): refused when any is over its limit. */
export async function checkRateLimits(checks: [RateLimitBucket, string][]): Promise<RateLimitResult> {
  return combineResults(await Promise.all(checks.map(([bucket, key]) => checkRateLimit(bucket, key))));
}

/** Boolean form for the buckets that don't show a wait time. Returns true when allowed. */
export async function rateLimit(bucket: RateLimitBucket, key: string): Promise<boolean> {
  return (await checkRateLimit(bucket, key)).success;
}

/**
 * A short lock (Redis SET NX with expiry): one run at a time of a long admin task.
 * Returns a release function, or null when someone holds it. Without Upstash (or when it fails)
 * it always succeeds: the services must stay safe to run twice anyway.
 */
export async function acquireLock(name: string, seconds: number): Promise<(() => Promise<void>) | null> {
  if (!configured) {
    warnNotConfigured();
    return async () => undefined;
  }
  const redis = Redis.fromEnv();
  const key = `tq:lock:${name}`;
  try {
    const ok = await redis.set(key, "1", { nx: true, ex: seconds });
    return ok ? async () => void (await redis.del(key).catch(() => undefined)) : null;
  } catch (error) {
    logFailure("lock", error);
    return async () => undefined;
  }
}

/** Client IP from the proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
