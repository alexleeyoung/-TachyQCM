/** Pure rate-limit helpers (the Upstash calls live in src/server/rate-limit.ts). */

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  /** When the window frees a slot again (ms since epoch); 0 when unknown. */
  reset: number;
}

export const ALLOWED: RateLimitResult = { success: true, remaining: Number.POSITIVE_INFINITY, reset: 0 };

/** Several keys checked for one request: refused when any is over; the latest reset wins. */
export function combineResults(results: RateLimitResult[]): RateLimitResult {
  const refused = results.filter((result) => !result.success);
  if (refused.length === 0) {
    return { success: true, remaining: Math.min(...results.map((r) => r.remaining), Number.POSITIVE_INFINITY), reset: 0 };
  }
  return { success: false, remaining: 0, reset: Math.max(...refused.map((r) => r.reset)) };
}

/** Whole minutes until `reset`, rounded up, at least 1. */
export function minutesUntil(reset: number, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((reset - now) / 60_000));
}

export function retryMessage(reset: number, now: number = Date.now()): string {
  return minutesMessage(minutesUntil(reset, now));
}

/** Email part of a key: trimmed and lowercased, never anything else from the form. */
export function emailKey(email: string): string {
  return `email:${email.trim().toLowerCase()}`;
}

export function ipKey(ip: string): string {
  return `ip:${ip}`;
}

export function ipEmailKey(ip: string, email: string): string {
  return `ip:${ip}:${emailKey(email)}`;
}

/** The login's Auth.js error code carries the wait: "RateLimited:7". */
export const RATE_LIMITED_CODE = "RateLimited";

export function rateLimitedCode(minutes: number): string {
  return `${RATE_LIMITED_CODE}:${minutes}`;
}

/** Minutes from a login error code, or null when it isn't a rate-limit code. */
export function minutesFromCode(code: string | undefined): number | null {
  if (!code || (code !== RATE_LIMITED_CODE && !code.startsWith(`${RATE_LIMITED_CODE}:`))) return null;
  const minutes = Number(code.slice(RATE_LIMITED_CODE.length + 1));
  return Number.isInteger(minutes) && minutes > 0 ? minutes : 15;
}

export function minutesMessage(minutes: number): string {
  return `Trop de tentatives. Réessaie dans ${minutes} minute${minutes > 1 ? "s" : ""}.`;
}
