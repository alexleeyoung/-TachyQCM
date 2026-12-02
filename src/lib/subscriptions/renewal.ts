// Subscription dates (Business Rule: a renewal starts at the current expiry, so no day is lost).

const DAY_MS = 24 * 60 * 60 * 1000;
/** Same threshold as the sidebar's "Renouveler" warning. */
export const EXPIRING_SOON_DAYS = 30;

export function addOneYear(date: Date): Date {
  const next = new Date(date);
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

/**
 * Window of a new subscription for one study year.
 * `latestExpiresAt` is the latest expiry of the user's subscriptions for that same year.
 */
export function computeGrantWindow(latestExpiresAt: Date | null, now: Date): { startsAt: Date; expiresAt: Date } {
  const startsAt = latestExpiresAt && latestExpiresAt.getTime() > now.getTime() ? new Date(latestExpiresAt) : new Date(now);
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
