import "server-only";

import type { Prisma, SubscriptionSource } from "@/generated/prisma/client";
import { currentPrice, launchPriceLabel } from "@/lib/faculty/price";
import { prisma } from "@/lib/prisma";
import { isReceiptStorageConfigured } from "@/lib/r2";
import { coverageStatus, daysLeft, grantStart, grantWindow, type GrantLength } from "@/lib/subscriptions/renewal";
import type { OtherFaculty, SubscriptionPageData, SubscriptionYearRow } from "@/types/subscription";

type Tx = Prisma.TransactionClient;

export type GrantReference =
  | { source: "CODE"; approvalCodeId: string }
  | { source: "RECEIPT"; paymentProofId: string }
  | { source: "ADMIN_GRANT"; grantedById: string };

/** A custom end date before the start of the new period (admin grant). */
export class GrantEndTooEarlyError extends Error {
  constructor(readonly startsAt: Date) {
    super("Grant end before its start");
  }
}

/** Serializes every change of one user's periods in one faculty year (grants, ends, transfers). */
export async function lockGrant(tx: Tx, userId: string, facultyYearId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant:${userId}:${facultyYearId}`}))`;
}

/**
 * The only place that creates subscriptions. A renewal starts at the current expiry of the
 * same faculty year (no day lost). The advisory lock serializes two grants for the same user
 * and faculty year (e.g. a code and an approved receipt at the same moment).
 * Codes and receipts give one year; an admin grant may give a month or end on a chosen day.
 */
export async function grantYear(
  tx: Tx,
  userId: string,
  facultyYearId: string,
  ref: GrantReference,
  now: Date = new Date(),
  length: GrantLength = { kind: "year" },
): Promise<{ id: string; startsAt: Date; expiresAt: Date }> {
  await lockGrant(tx, userId, facultyYearId);

  const latest = await tx.subscription.findFirst({
    where: { userId, facultyYearId },
    orderBy: { expiresAt: "desc" },
    select: { expiresAt: true },
  });
  const window = grantWindow(latest?.expiresAt ?? null, now, length);
  if (!window) throw new GrantEndTooEarlyError(grantStart(latest?.expiresAt ?? null, now));

  const created = await tx.subscription.create({
    data: {
      userId,
      facultyYearId,
      source: ref.source satisfies SubscriptionSource,
      approvalCodeId: ref.source === "CODE" ? ref.approvalCodeId : null,
      paymentProofId: ref.source === "RECEIPT" ? ref.paymentProofId : null,
      grantedById: ref.source === "ADMIN_GRANT" ? ref.grantedById : null,
      startsAt: window.startsAt,
      expiresAt: window.expiresAt,
    },
    select: { id: true },
  });
  return { id: created.id, ...window };
}

const SOURCE_LABELS: Record<SubscriptionSource, string> = {
  CODE: "Code",
  PAYMENT: "Paiement en ligne",
  RECEIPT: "Reçu",
  ADMIN_GRANT: "Offert",
};

const MAX_PROOFS_SHOWN = 10;

const LEVEL_SELECT = { select: { name: true, slug: true, unlocksAllYears: true } } as const;

/** Everything the /subscription page shows for one faculty, in a fixed number of queries. */
export async function getSubscriptionPageData(userId: string, facultyId: string, now: Date): Promise<SubscriptionPageData> {
  const [user, years, subscriptions, proofs] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { emailVerified: true } }),
    prisma.facultyYear.findMany({
      // A8: a hidden faculty sells nothing new (its subscribers keep their access)
      where: { facultyId, isActive: true, faculty: { isActive: true } },
      orderBy: { studyYear: { sortOrder: "asc" } },
      select: { id: true, priceDzd: true, promoPriceDzd: true, promoEndsAt: true, studyYear: LEVEL_SELECT },
    }),
    prisma.subscription.findMany({
      where: { userId, facultyYear: { facultyId } },
      orderBy: { expiresAt: "asc" },
      select: {
        facultyYearId: true,
        source: true,
        startsAt: true,
        expiresAt: true,
        facultyYear: { select: { studyYear: LEVEL_SELECT } },
      },
    }),
    prisma.paymentProof.findMany({
      where: { userId, facultyYear: { facultyId } },
      orderBy: { createdAt: "desc" },
      take: MAX_PROOFS_SHOWN,
      select: {
        id: true,
        amountDzd: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        reviewedAt: true,
        facultyYearId: true,
        facultyYear: { select: { studyYear: { select: { name: true } } } },
      },
    }),
  ]);

  // One row per faculty year: coverage end = latest expiry; current period = the one covering now
  const byYear = new Map<string, typeof subscriptions>();
  for (const s of subscriptions) byYear.set(s.facultyYearId, [...(byYear.get(s.facultyYearId) ?? []), s]);

  const rows: SubscriptionYearRow[] = [...byYear.values()].map((subs) => {
    const last = subs[subs.length - 1];
    const current = subs.find((s) => s.startsAt <= now && s.expiresAt > now) ?? last;
    const coverageEnd = last.expiresAt;
    const level = last.facultyYear.studyYear;
    return {
      facultyYearId: last.facultyYearId,
      slug: level.slug,
      yearName: level.name,
      unlocksAllYears: level.unlocksAllYears,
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
      const row = rows.find((r) => r.facultyYearId === y.id);
      // Shown here and in the drawer; the server computes it again when a receipt is uploaded
      const price = currentPrice(y, now);
      return {
        id: y.id,
        slug: y.studyYear.slug,
        name: y.studyYear.name,
        priceDzd: price.price,
        regularPriceDzd: price.regularPrice,
        launchLabel: price.promoEndsAt ? launchPriceLabel(price.promoEndsAt, now) : null,
        unlocksAllYears: y.studyYear.unlocksAllYears,
        coverageEnd: row && row.status !== "expired" ? row.coverageEnd : null,
        pendingProof: proofs.some((p) => p.facultyYearId === y.id && p.status === "PENDING"),
      };
    }),
    proofs: proofs.map((p) => ({
      id: p.id,
      facultyYearId: p.facultyYearId,
      yearName: p.facultyYear.studyYear.name,
      amountDzd: p.amountDzd,
      status: p.status,
      rejectionReason: p.rejectionReason,
      createdAt: p.createdAt.toISOString(),
      reviewedAt: p.reviewedAt?.toISOString() ?? null,
    })),
  };
}

/**
 * "Tes autres facultés" (S3): the student's active subscriptions in OTHER active faculties,
 * one entry per faculty with its years (latest expiry per year), in picker order.
 */
export async function getOtherFacultySubscriptions(userId: string, facultyId: string, now: Date): Promise<OtherFaculty[]> {
  const rows = await prisma.subscription.findMany({
    where: { userId, startsAt: { lte: now }, expiresAt: { gt: now }, facultyYear: { facultyId: { not: facultyId }, faculty: { isActive: true } } },
    orderBy: { expiresAt: "desc" },
    select: {
      facultyYearId: true,
      expiresAt: true,
      facultyYear: {
        select: {
          studyYear: { select: { name: true, sortOrder: true } },
          faculty: { select: { id: true, slug: true, name: true, code: true, color: true, emblemKey: true, sortOrder: true } },
        },
      },
    },
  });

  type Entry = Omit<OtherFaculty, "years"> & { order: number; years: (OtherFaculty["years"][number] & { order: number })[] };
  const faculties = new Map<string, Entry>();
  const seenYears = new Set<string>();
  for (const r of rows) {
    // Ordered by expiry, latest first: the first row of a year is its coverage end
    if (seenYears.has(r.facultyYearId)) continue;
    seenYears.add(r.facultyYearId);
    const f = r.facultyYear.faculty;
    const entry = faculties.get(f.id) ?? {
      slug: f.slug,
      name: f.name,
      code: f.code,
      color: f.color,
      emblemKey: f.emblemKey,
      order: f.sortOrder,
      years: [],
    };
    entry.years.push({ name: r.facultyYear.studyYear.name, expiresAt: r.expiresAt.toISOString(), order: r.facultyYear.studyYear.sortOrder });
    faculties.set(f.id, entry);
  }

  return [...faculties.values()]
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
    .map((f) => ({
      slug: f.slug,
      name: f.name,
      code: f.code,
      color: f.color,
      emblemKey: f.emblemKey,
      years: f.years.sort((a, b) => a.order - b.order).map((y) => ({ name: y.name, expiresAt: y.expiresAt })),
    }));
}
