import "server-only";

import { prisma } from "@/lib/prisma";
import { redeemCodeWith, type RedeemResult } from "@/lib/subscriptions/redeem";
import { isEmailVerified } from "@/server/account";
import { notifyActivation } from "@/server/subscription-notifications";
import { grantYear } from "@/server/subscriptions";

/** Approval code redemption (Business Rule 2), race-condition safe. */
export async function redeemCode(userId: string, rawCode: unknown, now: Date = new Date()): Promise<RedeemResult> {
  return redeemCodeWith(rawCode, userId, now, {
    isEmailVerified,
    transaction: (fn) =>
      prisma.$transaction((tx) =>
        fn({
          async claimCode(code, uid, at) {
            // Check + update in ONE statement: two people typing the same code → only one succeeds.
            // usedAt is the "used" flag (usedById becomes NULL when an account is deleted).
            const claimed = await tx.approvalCode.updateMany({
              where: { code, usedAt: null, validUntil: { gt: at } },
              data: { usedAt: at, usedById: uid },
            });
            if (claimed.count !== 1) return null;
            const row = await tx.approvalCode.findUniqueOrThrow({
              where: { code },
              select: {
                id: true,
                facultyYearId: true,
                facultyYear: { select: { studyYear: { select: { name: true } }, faculty: { select: { name: true, slug: true } } } },
              },
            });
            return {
              id: row.id,
              facultyYearId: row.facultyYearId,
              yearName: row.facultyYear.studyYear.name,
              facultyName: row.facultyYear.faculty.name,
              facultySlug: row.facultyYear.faculty.slug,
            };
          },
          // The code's own faculty year only, whatever the page it is typed on (S1)
          // and its notification in the same transaction, already seen (P4: the popup opens from the card)
          async grant(uid, facultyYearId, approvalCodeId, at) {
            const window = await grantYear(tx, uid, facultyYearId, { source: "CODE", approvalCodeId }, at);
            const activationId = await notifyActivation(tx, { subscriptionId: window.id, kind: "SUBSCRIPTION_ACTIVATED", seen: true, now: at });
            return { ...window, activationId };
          },
        }),
      ),
  });
}
