import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/prisma";

/**
 * Study years the user can open (Business Rules → Access to a study year).
 * - Students: years of their active subscriptions; Résidanat unlocks every year.
 * - Admins and sub admins bypass the check (admin views come in a later feature).
 */
export const getAccessibleStudyYearIds = cache(async (userId: string): Promise<string[]> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      subscriptions: {
        // A renewal starts at the current expiry: a future period doesn't count until it starts
        where: { startsAt: { lte: new Date() }, expiresAt: { gt: new Date() } },
        select: { studyYear: { select: { id: true, unlocksAllYears: true } } },
      },
    },
  });
  if (!user) return [];

  // Years subscribed directly stay open even when the admin hides the year
  const subscribed = user.subscriptions.map((s) => s.studyYear.id);
  const unlocksAll = user.role !== "USER" || user.subscriptions.some((s) => s.studyYear.unlocksAllYears);
  if (unlocksAll) {
    const all = await prisma.studyYear.findMany({ where: { isActive: true }, select: { id: true } });
    return [...new Set([...all.map((y) => y.id), ...subscribed])];
  }
  return [...new Set(subscribed)];
});
