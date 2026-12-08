// Subscription dates (Business Rule: a renewal starts at the current expiry, so no day is lost).

const DAY_MS = 24 * 60 * 60 * 1000;
/** Same threshold as the sidebar's "Renouveler" warning. */
export const EXPIRING_SOON_DAYS = 30;

export function addOneYear(date: Date): Date {
  const next = new Date(date);
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

export function addOneMonth(date: Date): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

/** How long a new period lasts: codes and receipts give a year; an admin grant may give less (admin part 11). */
export type GrantLength = { kind: "year" } | { kind: "month" } | { kind: "until"; end: Date };

/** Where a new period of a faculty year starts: at its current expiry while it runs (no day lost), else now. */
export function grantStart(latestExpiresAt: Date | null, now: Date): Date {
  return latestExpiresAt && latestExpiresAt.getTime() > now.getTime() ? new Date(latestExpiresAt) : new Date(now);
}

/**
 * Window of a new subscription for one faculty year, or null when a custom end date falls
 * before the start. `latestExpiresAt` is the latest expiry of the user's periods for that year.
 */
export function grantWindow(latestExpiresAt: Date | null, now: Date, length: GrantLength): { startsAt: Date; expiresAt: Date } | null {
  const startsAt = grantStart(latestExpiresAt, now);
  if (length.kind === "year") return { startsAt, expiresAt: addOneYear(startsAt) };
  if (length.kind === "month") return { startsAt, expiresAt: addOneMonth(startsAt) };
  return length.end.getTime() > startsAt.getTime() ? { startsAt, expiresAt: new Date(length.end) } : null;
}

/**
 * Window of a new one-year subscription for one study year.
 * `latestExpiresAt` is the latest expiry of the user's subscriptions for that same year.
 */
export function computeGrantWindow(latestExpiresAt: Date | null, now: Date): { startsAt: Date; expiresAt: Date } {
  const startsAt = grantStart(latestExpiresAt, now);
  return { startsAt, expiresAt: addOneYear(startsAt) };
}

export type CoverageStatus = "active" | "expiring" | "expired";

export function coverageStatus(coverageEnd: Date, now: Date): CoverageStatus {
  const msLeft = coverageEnd.getTime() - now.getTime();
  if (msLeft <= 0) return "expired";
  return msLeft < EXPIRING_SOON_DAYS * DAY_MS ? "expiring" : "active";
}

export function daysLeft(coverageEnd: Date, now: Date): number {
  return Math.max(0, Math.ceil((coverageEnd.getTime() - now.getTime()) / DAY_MS));
}
