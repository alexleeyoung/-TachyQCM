// Receipt approval, with the database injected so "approve twice → granted once" can be tested.
// The real implementation is in src/server/payment-proofs.ts.

export interface ApproveOps {
  /** Atomic claim: PENDING → APPROVED in one statement; null when it was no longer pending. */
  claimPending(proofId: string, reviewerId: string, now: Date): Promise<{ userId: string | null; facultyYearId: string } | null>;
  grant(userId: string, facultyYearId: string, proofId: string, now: Date): Promise<{ id: string; startsAt: Date; expiresAt: Date }>;
  audit(proofId: string, reviewerId: string, expiresAt: Date | null): Promise<void>;
  /** The student's notification and success popup (payment success), same transaction. */
  notify(subscriptionId: string, reviewerId: string, now: Date): Promise<void>;
}

export type ApproveResult =
  | { ok: true; userId: string | null; expiresAt: Date | null }
  | { ok: false; reason: "not_pending" };

export async function approveProofWith(
  proofId: string,
  reviewerId: string,
  now: Date,
  ops: ApproveOps,
): Promise<ApproveResult> {
  const claimed = await ops.claimPending(proofId, reviewerId, now);
  if (!claimed) return { ok: false, reason: "not_pending" };
  // A receipt of a deleted account is approved without a subscription (nobody to give it to)
  const window = claimed.userId ? await ops.grant(claimed.userId, claimed.facultyYearId, proofId, now) : null;
  await ops.audit(proofId, reviewerId, window?.expiresAt ?? null);
  if (window) await ops.notify(window.id, reviewerId, now);
  return { ok: true, userId: claimed.userId, expiresAt: window?.expiresAt ?? null };
}
