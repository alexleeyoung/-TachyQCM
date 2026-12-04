// Faculty transfer (I5): a subscription moves to the same level in another faculty and
// keeps its days. Pure: the transaction is in src/server/admin/subscriptions.ts.

const DAY_MS = 24 * 60 * 60 * 1000;
/** A period that hasn't started is "moved": kept in the history as a 1-second period ending now (the dates CHECK needs expires > starts). */
const MOVED_PERIOD_MS = 1000;

/** "La 3ème année n'est pas ouverte à Oran" (Résidanat is masculine). */
export function levelNotOpenMessage(level: { name: string; unlocksAllYears: boolean }, facultyName: string): string {
  return level.unlocksAllYears
    ? `Le ${level.name} n'est pas ouvert à ${facultyName}`
    : `La ${level.name} n'est pas ouverte à ${facultyName}`;
}

export interface Period {
  startsAt: Date;
  expiresAt: Date;
}

export interface TransferPlan {
  /** Time the student keeps, in ms. */
  remainingMs: number;
  /** The same, in days (rounded up, like the subscription page). */
  daysKept: number;
  /** Whether the old period was running (ended now) or not started yet (moved). */
  started: boolean;
  /** The old row's new dates: it ends now, nothing is deleted. */
  old: Period;
  /** The new period on the target faculty year. */
  next: Period;
}

/**
 * - A running period keeps `expiresAt − now`; one that hasn't started (a renewal) keeps its whole length.
 * - The old row ends now; a period that hasn't started is moved to a 1-second period ending now.
 * - The new period starts now, or at the target year's current expiry when it is still active
 *   (like a renewal: no day lost on either side).
 * Null when the period is already over (nothing to transfer).
 */
export function planTransfer(period: Period, targetLatestExpiresAt: Date | null, now: Date): TransferPlan | null {
  const nowMs = now.getTime();
  const startMs = period.startsAt.getTime();
  const endMs = period.expiresAt.getTime();
  if (endMs <= nowMs) return null;

  const started = startMs <= nowMs;
  const remainingMs = started ? endMs - nowMs : endMs - startMs;
  // A period starting exactly now can't end now (expires > starts): it is treated as moved
  const oldStartMs = started && startMs < nowMs ? startMs : nowMs - MOVED_PERIOD_MS;

  const targetEndMs = targetLatestExpiresAt?.getTime() ?? 0;
  const nextStartMs = targetEndMs > nowMs ? targetEndMs : nowMs;

  return {
    remainingMs,
    daysKept: Math.ceil(remainingMs / DAY_MS),
    started,
    old: { startsAt: new Date(oldStartMs), expiresAt: new Date(nowMs) },
    next: { startsAt: new Date(nextStartMs), expiresAt: new Date(nextStartMs + remainingMs) },
  };
}
