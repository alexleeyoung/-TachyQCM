import { redeemCodeSchema } from "@/lib/subscriptions/codes";

// Business Rule 2, with the database injected so it can be unit tested.
// The real implementation is in src/server/codes.ts. A code grants its own
// faculty year only (one faculty, one level).

/** A claimed code: its own faculty year, which may belong to another faculty than the page (S1). */
export interface ClaimedCode {
  id: string;
  facultyYearId: string;
  yearName: string;
  facultyName: string;
  facultySlug: string;
}

export interface RedeemOps {
  /** Atomic claim: marks the code used only if it is unused and not past validUntil. */
  claimCode(code: string, userId: string, now: Date): Promise<ClaimedCode | null>;
  /** Creates the period (and its notification: `activationId`, payment success). */
  grant(
    userId: string,
    facultyYearId: string,
    approvalCodeId: string,
    now: Date,
  ): Promise<{ startsAt: Date; expiresAt: Date; activationId?: string | null }>;
}

export interface RedeemDeps {
  isEmailVerified(userId: string): Promise<boolean>;
  /** Runs the claim and the grant in one transaction. */
  transaction<T>(fn: (ops: RedeemOps) => Promise<T>): Promise<T>;
}

export type RedeemResult =
  | {
      ok: true;
      facultyYearId: string;
      yearName: string;
      facultyName: string;
      facultySlug: string;
      expiresAt: Date;
      renewed: boolean;
      /** The success popup's notification (already seen: the student did it themself). */
      activationId: string | null;
    }
  | { ok: false; reason: "format" | "invalid" | "unverified" };

export async function redeemCodeWith(
  rawCode: unknown,
  userId: string,
  now: Date,
  deps: RedeemDeps,
): Promise<RedeemResult> {
  const parsed = redeemCodeSchema.safeParse({ code: rawCode });
  if (!parsed.success) return { ok: false, reason: "format" };
  if (!(await deps.isEmailVerified(userId))) return { ok: false, reason: "unverified" };

  return deps.transaction(async (ops) => {
    const code = await ops.claimCode(parsed.data.code, userId, now);
    // Unknown, already used and expired codes all give the same answer
    if (!code) return { ok: false, reason: "invalid" } as const;
    const window = await ops.grant(userId, code.facultyYearId, code.id, now);
    return {
      ok: true,
      facultyYearId: code.facultyYearId,
      yearName: code.yearName,
      facultyName: code.facultyName,
      facultySlug: code.facultySlug,
      expiresAt: window.expiresAt,
      renewed: window.startsAt.getTime() > now.getTime(),
      activationId: window.activationId ?? null,
    } as const;
  });
}
