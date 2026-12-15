// Auth rate-limit checks: npm run rate-limit:check
//
// Calls the real Upstash (from .env) through src/server/rate-limit.ts with keys unique to this
// run, deleted at the end. No database. Checks every row of the rate-limiting spec: allowed up to
// its limit then refused, the wait message, and the per-email rows refused from another IP.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: the rate-limit module reads the Upstash variables on import

import { randomUUID } from "node:crypto";

import { Redis } from "@upstash/redis";

import { emailKey, ipEmailKey, ipKey, retryMessage } from "@/lib/rate-limit";
import { checkRateLimits, type RateLimitBucket } from "@/server/rate-limit";

let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` (${detail})` : ""}`);
}

const run = randomUUID().slice(0, 8);
const ip = `203.0.113.${Math.floor(Math.random() * 200)}-${run}`;
const otherIp = `198.51.100.7-${run}`;
const email = `check-${run}@tachyqcm.test`;

/** Allowed `limit` times, refused the next time; returns the refused result. */
async function exhaust(label: string, bucket: RateLimitBucket, key: string, limit: number) {
  let allowed = 0;
  for (let i = 0; i < limit; i += 1) if ((await checkRateLimits([[bucket, key]])).success) allowed += 1;
  const over = await checkRateLimits([[bucket, key]]);
  check(`${label}: ${limit} allowed, then refused`, allowed === limit && !over.success, `${allowed} allowed`);
  return over;
}

async function main() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    console.error("UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not set: nothing to check.");
    process.exit(1);
  }

  const login = await exhaust("Login per IP + email", "login", ipEmailKey(ip, email), 5);
  const message = retryMessage(login.reset);
  check("Wait message in minutes", /^Trop de tentatives\. Réessaie dans (1[0-5]|[1-9]) minutes?\.$/.test(message), message);

  await exhaust("Login per email", "login-email", emailKey(email), 10);
  const fromOtherIp = await checkRateLimits([
    ["login", ipEmailKey(otherIp, email)],
    ["login-email", emailKey(email)],
  ]);
  check("Login: same email from another IP refused", !fromOtherIp.success);

  await exhaust("Register per IP", "register", ipKey(ip), 20);
  await exhaust("Forgot password per IP", "forgot-password", ipKey(ip), 20);
  await exhaust("Forgot password per email", "forgot-password-email", emailKey(email), 3);
  const forgotOtherIp = await checkRateLimits([
    ["forgot-password", ipKey(otherIp)],
    ["forgot-password-email", emailKey(email)],
  ]);
  check("Forgot password: same email from another IP refused", !forgotOtherIp.success);
  const setup = await checkRateLimits([
    ["forgot-password", `user:check-${run}`],
    ["forgot-password-email", emailKey(email)],
  ]);
  check("Password setup shares the per-email limit", !setup.success);

  await exhaust("Reset password per IP", "reset-password", ipKey(ip), 5);
  await exhaust("Resend verification per IP + email", "resend-verification", ipEmailKey(ip, email), 3);
  await exhaust("Session takeover per user", "takeover", `user:check-${run}`, 10);

  const fresh = await checkRateLimits([["register", ipKey(otherIp)]]);
  check("Another IP can still register", fresh.success);
}

async function cleanup() {
  const redis = Redis.fromEnv();
  let cursor = "0";
  let deleted = 0;
  do {
    const [next, keys] = await redis.scan(cursor, { match: `tq:rl:*${run}*`, count: 500 });
    cursor = String(next);
    if (keys.length) deleted += await redis.del(...keys);
  } while (cursor !== "0");
  console.log(`Cleanup: ${deleted} test keys deleted.`);
}

main()
  .catch((error) => {
    failures += 1;
    console.error(error);
  })
  .finally(async () => {
    await cleanup().catch((error) => console.error("Cleanup failed", error));
    console.log(failures ? `\n${failures} check(s) failed.` : "\nAll rate-limit checks passed.");
    process.exit(failures ? 1 : 0);
  });
