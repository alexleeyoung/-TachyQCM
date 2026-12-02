import "server-only";

import type { Prisma, SubscriptionSource } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isReceiptStorageConfigured } from "@/lib/r2";
import { computeGrantWindow, coverageStatus, daysLeft } from "@/lib/subscriptions/renewal";
import type { SubscriptionPageData, SubscriptionYearRow } from "@/types/subscription";

type Tx = Prisma.TransactionClient;

export type GrantReference =
  | { source: "CODE"; approvalCodeId: string }
  | { source: "RECEIPT"; paymentProofId: string };

/**
 * The only place that creates subscriptions. A renewal starts at the current expiry of the
 * same study year (no day lost). The advisory lock serializes two grants for the same user
 * and year (e.g. a code and an approved receipt at the same moment).
 */
export async function grantYear(
  tx: Tx,
  userId: string,
  studyYearId: string,
  ref: GrantReference,
  now: Date = new Date(),
): Promise<{ startsAt: Date; expiresAt: Date }> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant:${userId}:${studyYearId}`}))`;

  const latest = await tx.subscription.findFirst({
    where: { userId, studyYearId },
    orderBy: { expiresAt: "desc" },
    select: { expiresAt: true },
  });
  const window = computeGrantWindow(latest?.expiresAt ?? null, now);

  await tx.subscription.create({
    data: {
      userId,
      studyYearId,
      source: ref.source satisfies SubscriptionSource,
      approvalCodeId: ref.source === "CODE" ? ref.approvalCodeId : null,
      paymentProofId: ref.source === "RECEIPT" ? ref.paymentProofId : null,
      startsAt: window.startsAt,
      expiresAt: window.expiresAt,
    },
    select: { id: true },
  });
  return window;
}

const SOURCE_LABELS: Record<SubscriptionSource, string> = {
  CODE: "Code",
  PAYMENT: "Paiement en ligne",
  RECEIPT: "Reçu",
  ADMIN_GRANT: "Offert",
};

const MAX_PROOFS_SHOWN = 10;

/** Everything the /subscription page shows, in a fixed number of queries. */
export async function getSubscriptionPageData(userId: string, now: Date): Promise<SubscriptionPageData> {
  const [user, years, subscriptions, proofs] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { emailVerified: true } }),
    prisma.studyYear.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, slug: true, name: true, priceDzd: true, unlocksAllYears: true },
    }),
    prisma.subscription.findMany({
      where: { userId },
      orderBy: { expiresAt: "asc" },
      select: {
        studyYearId: true,
        source: true,
        startsAt: true,
        expiresAt: true,
        studyYear: { select: { name: true, slug: true, unlocksAllYears: true } },
      },
    }),
    prisma.paymentProof.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: MAX_PROOFS_SHOWN,
      select: {
        id: true,
        amountDzd: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        reviewedAt: true,
        studyYearId: true,
        studyYear: { select: { name: true } },
      },
    }),
  ]);

  // One row per study year: coverage end = latest expiry; current period = the one covering now
  const byYear = new Map<string, typeof subscriptions>();
  for (const s of subscriptions) byYear.set(s.studyYearId, [...(byYear.get(s.studyYearId) ?? []), s]);

  const rows: SubscriptionYearRow[] = [...byYear.values()].map((subs) => {
    const last = subs[subs.length - 1];
    const current = subs.find((s) => s.startsAt <= now && s.expiresAt > now) ?? last;
    const coverageEnd = last.expiresAt;
    return {
      studyYearId: last.studyYearId,
      slug: last.studyYear.slug,
      yearName: last.studyYear.name,
      unlocksAllYears: last.studyYear.unlocksAllYears,
      status: coverageStatus(coverageEnd, now),
      periodStart: current.startsAt.toISOString(),
      periodEnd: current.expiresAt.toISOString(),
      coverageEnd: coverageEnd.toISOString(),
      renewed: coverageEnd.getTime() > current.expiresAt.getTime(),
      daysLeft: daysLeft(coverageEnd, now),
      sourceLabel: SOURCE_LABELS[current.source],
    };
  });
  rows.sort((a, b) => b.coverageEnd.localeCompare(a.coverageEnd));

  const residanatActive = rows.some((r) => r.unlocksAllYears && r.status !== "expired");

  return {
    emailVerified: user.emailVerified !== null,
    receiptUploadAvailable: isReceiptStorageConfigured(),
    residanatActive,
    subscriptions: rows,
    years: years.map((y) => {
      const row = rows.find((r) => r.studyYearId === y.id);
      return {
        id: y.id,
        slug: y.slug,
        name: y.name,
        priceDzd: y.priceDzd,
        unlocksAllYears: y.unlocksAllYears,
        coverageEnd: row && row.status !== "expired" ? row.coverageEnd : null,
        pendingProof: proofs.some((p) => p.studyYearId === y.id && p.status === "PENDING"),
      };
    }),
    proofs: proofs.map((p) => ({
      id: p.id,
      studyYearId: p.studyYearId,
      yearName: p.studyYear.name,
      amountDzd: p.amountDzd,
      status: p.status,
      rejectionReason: p.rejectionReason,
      createdAt: p.createdAt.toISOString(),
      reviewedAt: p.reviewedAt?.toISOString() ?? null,
    })),
  };
}
