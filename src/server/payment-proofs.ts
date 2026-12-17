import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import {
  monthRange,
  shapeRevenue,
  shiftMonth,
  type HistorySort,
  type HistoryState,
  type HistoryStatus,
} from "@/lib/admin/payments";
import { algiersDayEnd, algiersDayStart, likeContains } from "@/lib/admin/question-bank";
import { pageWindow } from "@/lib/admin/table-url";
import { levelShort } from "@/lib/faculty/labels";
import { currentPrice } from "@/lib/faculty/price";
import { prisma } from "@/lib/prisma";
import { deleteReceipt, isReceiptStorageConfigured, putReceipt, receiptUrl } from "@/lib/r2";
import { MAX_RECEIPT_BYTES, RECEIPT_RETENTION_DAYS, detectImageType } from "@/lib/subscriptions/receipts";
import { approveProofWith } from "@/lib/subscriptions/review";
import { getFacultyAccess } from "@/server/access";
import { isEmailVerified } from "@/server/account";
import { writeAudit } from "@/server/audit";
import { sendReceiptApprovedEmail, sendReceiptRejectedEmail } from "@/server/email";
import { notifyActivation, notifyReceiptRejected } from "@/server/subscription-notifications";
import { grantYear } from "@/server/subscriptions";
import type { PaymentFaculty, ProofDetail, ProofHistoryResult, RevenueSummary } from "@/types/admin-payments";
import type { PendingProof } from "@/types/subscription";

const DAY_MS = 24 * 60 * 60 * 1000;

// ------------------------------------------------------------
// Student: upload
// ------------------------------------------------------------

export interface ProofInput {
  facultyYearId: string;
  note: string | null;
  paidOn: Date | null;
}

export type SubmitProofResult =
  | { ok: true; yearName: string }
  | {
      ok: false;
      reason: "unverified" | "unavailable" | "year" | "included" | "pending" | "too_large" | "bad_type" | "empty";
    };

export async function submitPaymentProof(userId: string, input: ProofInput, file: File): Promise<SubmitProofResult> {
  if (!(await isEmailVerified(userId))) return { ok: false, reason: "unverified" };
  if (!isReceiptStorageConfigured()) return { ok: false, reason: "unavailable" };
  if (file.size === 0) return { ok: false, reason: "empty" };
  if (file.size > MAX_RECEIPT_BYTES) return { ok: false, reason: "too_large" };

  const now = new Date();
  const [year, pending] = await Promise.all([
    prisma.facultyYear.findFirst({
      where: { id: input.facultyYearId, isActive: true, faculty: { isActive: true } },
      select: {
        id: true,
        facultyId: true,
        priceDzd: true,
        promoPriceDzd: true,
        promoEndsAt: true,
        faculty: { select: { slug: true } },
        studyYear: { select: { slug: true, name: true, unlocksAllYears: true } },
      },
    }),
    prisma.paymentProof.findFirst({
      where: { userId, facultyYearId: input.facultyYearId, status: "PENDING" },
      select: { id: true },
    }),
  ]);
  if (!year) return { ok: false, reason: "year" };
  if (pending) return { ok: false, reason: "pending" };
  // Already included: a Résidanat of the SAME faculty (F3), or the same level bought in another
  // faculty (visit, V5). A direct subscription here is a renewal and stays allowed: a free
  // trial of this very year gives "direct", so its student can pay for the level they try.
  const access = (await getFacultyAccess(userId, year.facultyId)).find((a) => a.id === year.id);
  if (access && (access.via === "residanat" || access.via === "visit")) return { ok: false, reason: "included" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { ok: false, reason: "bad_type" };

  const key = `receipts/${year.faculty.slug}/${year.studyYear.slug}/${randomUUID()}.${type.ext}`;
  await putReceipt(key, bytes, type.mime);
  try {
    await prisma.paymentProof.create({
      data: {
        userId,
        facultyYearId: year.id,
        // Price at upload time, launch price included
        amountDzd: currentPrice(year, now).price,
        imageKey: key,
        imageSha256: createHash("sha256").update(bytes).digest("hex"),
        note: input.note,
        paidOn: input.paidOn,
      },
      select: { id: true },
    });
  } catch (error) {
    await deleteReceipt(key).catch(() => undefined);
    // Partial unique index: another pending receipt was created at the same moment
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, reason: "pending" };
    throw error;
  }
  return { ok: true, yearName: year.studyYear.name };
}

// ------------------------------------------------------------
// Admin: queue, image, approve, reject
// ------------------------------------------------------------


export async function countPendingProofs(): Promise<number> {
  return prisma.paymentProof.count({ where: { status: "PENDING" } });
}

/** Every faculty (hidden ones too) with its pending receipts: the chips of the payments page, in picker order. */
export async function listPaymentFaculties(): Promise<PaymentFaculty[]> {
  const [faculties, groups] = await Promise.all([
    prisma.faculty.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true, color: true, isActive: true },
    }),
    prisma.$queryRaw<{ faculty_id: string; count: number }[]>`
      SELECT fy.faculty_id, COUNT(*)::int AS count
      FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
      WHERE p.status = 'PENDING'
      GROUP BY fy.faculty_id`,
  ]);
  return faculties.map((f) => ({ ...f, pending: groups.find((g) => g.faculty_id === f.id)?.count ?? 0 }));
}

/** The queue, oldest first; `facultyId` keeps one faculty's receipts. */
export async function listPendingProofs(facultyId?: string): Promise<PendingProof[]> {
  const proofs = await prisma.paymentProof.findMany({
    where: { status: "PENDING", ...(facultyId ? { facultyYear: { facultyId } } : {}) },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      amountDzd: true,
      reference: true,
      paidOn: true,
      note: true,
      createdAt: true,
      imageKey: true,
      imageSha256: true,
      user: { select: { name: true, email: true } },
      facultyYear: {
        select: {
          priceDzd: true,
          promoPriceDzd: true,
          promoEndsAt: true,
          faculty: { select: { name: true, isActive: true } },
          studyYear: { select: { name: true, slug: true } },
        },
      },
    },
  });
  const now = new Date();
  if (proofs.length === 0) return [];

  // One query for the duplicate warnings of the whole queue
  const hashes = proofs.map((p) => p.imageSha256);
  const references = proofs.flatMap((p) => (p.reference ? [p.reference] : []));
  const similar = await prisma.paymentProof.findMany({
    where: { OR: [{ imageSha256: { in: hashes } }, ...(references.length ? [{ reference: { in: references } }] : [])] },
    select: { id: true, status: true, imageSha256: true, reference: true, createdAt: true, user: { select: { email: true } } },
  });

  return proofs.map((p) => ({
    id: p.id,
    studentName: p.user?.name ?? null,
    studentEmail: p.user?.email ?? null,
    yearName: `${levelShort(p.facultyYear.studyYear)} · ${p.facultyYear.faculty.name}`,
    facultyHidden: !p.facultyYear.faculty.isActive,
    amountDzd: p.amountDzd,
    currentPriceDzd: currentPrice(p.facultyYear, now).price,
    reference: p.reference,
    paidOn: p.paidOn?.toISOString().slice(0, 10) ?? null,
    note: p.note,
    createdAt: p.createdAt.toISOString(),
    hasImage: p.imageKey !== null,
    duplicates: similar
      .filter((s) => s.id !== p.id && (s.imageSha256 === p.imageSha256 || (p.reference && s.reference === p.reference)))
      .map((s) => ({ id: s.id, status: s.status, studentEmail: s.user?.email ?? null, createdAt: s.createdAt.toISOString() })),
  }));
}

export async function getProofImageUrl(proofId: string): Promise<string | null> {
  const proof = await prisma.paymentProof.findUnique({ where: { id: proofId }, select: { imageKey: true } });
  if (!proof?.imageKey || !isReceiptStorageConfigured()) return null;
  return receiptUrl(proof.imageKey);
}

// ------------------------------------------------------------
// Admin: history, detail, revenue (admin part 10)
// ------------------------------------------------------------

interface HistorySqlRow {
  id: string;
  created_at: Date;
  reviewed_at: Date;
  student_name: string | null;
  student_email: string | null;
  faculty_name: string;
  faculty_color: string;
  faculty_active: boolean;
  level_slug: string;
  level_name: string;
  amount_dzd: number;
  status: "APPROVED" | "REJECTED";
  reviewer_name: string | null;
  reviewer_email: string | null;
  total: number;
}

const HISTORY_ORDER: Record<HistorySort, Prisma.Sql> = {
  recent: Prisma.sql`p.reviewed_at DESC, p.id`,
  oldest: Prisma.sql`p.reviewed_at ASC, p.id`,
  amount: Prisma.sql`p.amount_dzd DESC, p.reviewed_at DESC, p.id`,
};

const STATUS_SQL: Record<HistoryStatus, string> = { approved: "APPROVED", rejected: "REJECTED" };

function historyWhere(state: HistoryState, facultyId: string | null): Prisma.Sql {
  const where: Prisma.Sql[] = [Prisma.sql`p.status <> 'PENDING'`, Prisma.sql`p.reviewed_at IS NOT NULL`];
  if (facultyId) where.push(Prisma.sql`fy.faculty_id = ${facultyId}`);
  const { level, status, reviewer } = state.filters;
  if (level.length > 0) where.push(Prisma.sql`fy.study_year_id IN (${Prisma.join(level)})`);
  if (status.length > 0) where.push(Prisma.sql`p.status::text IN (${Prisma.join(status.map((s) => STATUS_SQL[s as HistoryStatus]))})`);
  if (reviewer.length > 0) where.push(Prisma.sql`p.reviewed_by_id IN (${Prisma.join(reviewer)})`);
  if (state.from) where.push(Prisma.sql`p.reviewed_at >= ${algiersDayStart(state.from)}`);
  if (state.to) where.push(Prisma.sql`p.reviewed_at < ${algiersDayEnd(state.to)}`);
  // Every word in the student's name or email, accents and case ignored
  for (const term of state.q.split(/\s+/).filter(Boolean)) {
    where.push(
      Prisma.sql`unaccent(lower(coalesce(u.name, '') || ' ' || coalesce(u.email, ''))) LIKE unaccent(lower(${likeContains(term)}))`,
    );
  }
  return Prisma.join(where, " AND ");
}

async function readHistoryPage(state: HistoryState, facultyId: string | null, skip: number): Promise<HistorySqlRow[]> {
  return prisma.$queryRaw<HistorySqlRow[]>`
    SELECT p.id, p.created_at, p.reviewed_at, u.name AS student_name, u.email AS student_email,
           f.name AS faculty_name, f.color AS faculty_color, f.is_active AS faculty_active,
           sy.slug AS level_slug, sy.name AS level_name, p.amount_dzd, p.status::text AS status,
           r.name AS reviewer_name, r.email AS reviewer_email, COUNT(*) OVER ()::int AS total
    FROM payment_proofs p
    JOIN faculty_years fy ON fy.id = p.faculty_year_id
    JOIN faculties f ON f.id = fy.faculty_id
    JOIN study_years sy ON sy.id = fy.study_year_id
    LEFT JOIN users u ON u.id = p.user_id
    LEFT JOIN users r ON r.id = p.reviewed_by_id
    WHERE ${historyWhere(state, facultyId)}
    ORDER BY ${HISTORY_ORDER[state.sort]}
    LIMIT ${state.size} OFFSET ${skip}`;
}

/** Reviewed receipts, newest review first by default; one query per page (two when the page was past the end). */
export async function listProofHistory(state: HistoryState, facultyId: string | null): Promise<ProofHistoryResult> {
  const [firstTry, levels, reviewers] = await Promise.all([
    readHistoryPage(state, facultyId, (state.page - 1) * state.size),
    prisma.studyYear.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true } }),
    prisma.$queryRaw<{ id: string; name: string | null; email: string }[]>`
      SELECT u.id, u.name, u.email FROM users u
      WHERE u.id IN (SELECT DISTINCT reviewed_by_id FROM payment_proofs WHERE reviewed_by_id IS NOT NULL)
      ORDER BY u.name NULLS LAST, u.email`,
  ]);
  let rows = firstTry;
  let total = rows[0]?.total ?? 0;
  if (rows.length === 0 && state.page > 1) {
    // Past the last page (filters narrowed the list): count, then read the last page
    const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count
      FROM payment_proofs p
      JOIN faculty_years fy ON fy.id = p.faculty_year_id
      LEFT JOIN users u ON u.id = p.user_id
      WHERE ${historyWhere(state, facultyId)}`;
    total = count;
    if (total > 0) rows = await readHistoryPage(state, facultyId, pageWindow(total, state.page, state.size).skip);
  }

  return {
    rows: rows.map((r) => ({
      id: r.id,
      createdAt: r.created_at.toISOString(),
      reviewedAt: r.reviewed_at.toISOString(),
      studentName: r.student_name,
      studentEmail: r.student_email,
      facultyName: r.faculty_name,
      facultyColor: r.faculty_color,
      facultyHidden: !r.faculty_active,
      level: levelShort({ slug: r.level_slug, name: r.level_name }),
      amountDzd: r.amount_dzd,
      method: "RECEIPT",
      status: r.status,
      reviewerName: r.reviewer_name ?? r.reviewer_email,
    })),
    total,
    window: pageWindow(total, state.page, state.size),
    levels: levels.map((l) => ({ id: l.id, label: levelShort(l) })),
    reviewers: reviewers.map((r) => ({ id: r.id, label: r.name ?? r.email })),
  };
}

/** One receipt for the detail sheet, with a fresh image link when the image still exists. */
export async function getProofDetail(proofId: string): Promise<ProofDetail | null> {
  const p = await prisma.paymentProof.findUnique({
    where: { id: proofId },
    select: {
      id: true,
      status: true,
      amountDzd: true,
      reference: true,
      paidOn: true,
      note: true,
      createdAt: true,
      reviewedAt: true,
      rejectionReason: true,
      imageKey: true,
      imagePurgedAt: true,
      user: { select: { name: true, email: true } },
      reviewedBy: { select: { name: true, email: true } },
      subscription: { select: { startsAt: true, expiresAt: true } },
      facultyYear: { select: { faculty: { select: { name: true, isActive: true } }, studyYear: { select: { name: true, slug: true } } } },
    },
  });
  if (!p) return null;
  const imageUrl = p.imageKey && isReceiptStorageConfigured() ? await receiptUrl(p.imageKey) : null;
  return {
    id: p.id,
    status: p.status,
    studentName: p.user?.name ?? null,
    studentEmail: p.user?.email ?? null,
    yearName: `${levelShort(p.facultyYear.studyYear)} · ${p.facultyYear.faculty.name}`,
    facultyHidden: !p.facultyYear.faculty.isActive,
    amountDzd: p.amountDzd,
    reference: p.reference,
    paidOn: p.paidOn?.toISOString().slice(0, 10) ?? null,
    note: p.note,
    createdAt: p.createdAt.toISOString(),
    reviewedAt: p.reviewedAt?.toISOString() ?? null,
    reviewerName: p.reviewedBy ? (p.reviewedBy.name ?? p.reviewedBy.email) : null,
    rejectionReason: p.rejectionReason,
    imageUrl,
    imagePurgedAt: p.imagePurgedAt?.toISOString() ?? null,
    subscription: p.subscription
      ? { startsAt: p.subscription.startsAt.toISOString(), expiresAt: p.subscription.expiresAt.toISOString() }
      : null,
  };
}

/**
 * Approved receipts of `month` and the month before, by approval date in Algiers time.
 * Amounts are what the student paid (`amountDzd`, launch price included), never today's price.
 * Only receipts today: Chargily payments (`payments`, PAID) join here when online payment lands.
 */
export async function getRevenueSummary(month: string, facultyId: string | null): Promise<RevenueSummary> {
  const { start: previousStart } = monthRange(shiftMonth(month, -1));
  const { start, end } = monthRange(month);
  const [rows, faculties, levels] = await Promise.all([
    prisma.$queryRaw<{ faculty_id: string; study_year_id: string; amount: bigint; count: number; previous_amount: bigint; previous_count: number }[]>`
      SELECT fy.faculty_id, fy.study_year_id,
             COALESCE(SUM(p.amount_dzd) FILTER (WHERE p.reviewed_at >= ${start}), 0)::bigint AS amount,
             COUNT(*) FILTER (WHERE p.reviewed_at >= ${start})::int AS count,
             COALESCE(SUM(p.amount_dzd) FILTER (WHERE p.reviewed_at < ${start}), 0)::bigint AS previous_amount,
             COUNT(*) FILTER (WHERE p.reviewed_at < ${start})::int AS previous_count
      FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
      WHERE p.status = 'APPROVED' AND p.reviewed_at >= ${previousStart} AND p.reviewed_at < ${end}
      GROUP BY fy.faculty_id, fy.study_year_id`,
    prisma.faculty.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, color: true, isActive: true },
    }),
    prisma.studyYear.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true } }),
  ]);
  return shapeRevenue(
    month,
    rows.map((r) => ({
      facultyId: r.faculty_id,
      studyYearId: r.study_year_id,
      amount: Number(r.amount),
      count: r.count,
      previousAmount: Number(r.previous_amount),
      previousCount: r.previous_count,
    })),
    faculties,
    levels.map((l) => ({ id: l.id, label: levelShort(l) })),
    facultyId,
  );
}

async function studentContact(proofId: string) {
  return prisma.paymentProof.findUnique({
    where: { id: proofId },
    select: {
      user: { select: { email: true } },
      facultyYear: { select: { faculty: { select: { slug: true } }, studyYear: { select: { name: true } } } },
    },
  });
}

/** The faculty of a receipt's year, for its audit row (the log filters on it). */
async function proofFacultyId(tx: Prisma.TransactionClient, id: string): Promise<string | null> {
  const row = await tx.paymentProof.findUnique({ where: { id }, select: { facultyYear: { select: { facultyId: true } } } });
  return row?.facultyYear.facultyId ?? null;
}

/** Approve once: the claim, the subscription and the audit row are one transaction. */
export async function approvePaymentProof(proofId: string, reviewerId: string): Promise<boolean> {
  const now = new Date();
  const result = await prisma.$transaction((tx) =>
    approveProofWith(proofId, reviewerId, now, {
      async claimPending(id, reviewer, at) {
        const claimed = await tx.paymentProof.updateMany({
          where: { id, status: "PENDING" },
          data: { status: "APPROVED", reviewedById: reviewer, reviewedAt: at },
        });
        if (claimed.count !== 1) return null;
        return tx.paymentProof.findUniqueOrThrow({ where: { id }, select: { userId: true, facultyYearId: true } });
      },
      grant: (userId, facultyYearId, id, at) =>
        grantYear(tx, userId, facultyYearId, { source: "RECEIPT", paymentProofId: id }, at),
      audit: async (id, reviewer, expiresAt) =>
        writeAudit(tx, {
          actorId: reviewer,
          action: "UPDATE",
          entityType: "payment_proof",
          entityId: id,
          facultyId: await proofFacultyId(tx, id),
          before: { status: "PENDING" },
          after: { status: "APPROVED", subscriptionExpiresAt: expiresAt?.toISOString() ?? null },
        }),
      notify: async (subscriptionId, reviewer, at) => {
        await notifyActivation(tx, { subscriptionId, kind: "SUBSCRIPTION_ACTIVATED", actorId: reviewer, now: at });
      },
    }),
  );
  if (!result.ok) return false;

  const contact = await studentContact(proofId);
  if (contact?.user?.email && result.expiresAt) {
    await sendReceiptApprovedEmail(contact.user.email, contact.facultyYear.studyYear.name, result.expiresAt, contact.facultyYear.faculty.slug).catch((e) =>
      console.error("[receipt] approval email failed", e),
    );
  }
  return true;
}

export async function rejectPaymentProof(proofId: string, reviewerId: string, reason: string): Promise<boolean> {
  const now = new Date();
  const rejected = await prisma.$transaction(async (tx) => {
    const claimed = await tx.paymentProof.updateMany({
      where: { id: proofId, status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: reason, reviewedById: reviewerId, reviewedAt: now },
    });
    if (claimed.count !== 1) return false;
    await writeAudit(tx, {
      actorId: reviewerId,
      action: "UPDATE",
      entityType: "payment_proof",
      entityId: proofId,
      facultyId: await proofFacultyId(tx, proofId),
      before: { status: "PENDING" },
      after: { status: "REJECTED", reason },
    });
    await notifyReceiptRejected(tx, proofId, reviewerId, reason, now);
    return true;
  });
  if (!rejected) return false;

  const contact = await studentContact(proofId);
  if (contact?.user?.email) {
    await sendReceiptRejectedEmail(contact.user.email, contact.facultyYear.studyYear.name, reason, contact.facultyYear.faculty.slug).catch((e) =>
      console.error("[receipt] rejection email failed", e),
    );
  }
  return true;
}

// ------------------------------------------------------------
// Retention: images deleted 90 days after review (daily cron)
// ------------------------------------------------------------

export async function purgeReviewedReceiptImages(now: Date = new Date()): Promise<number> {
  if (!isReceiptStorageConfigured()) return 0;
  const cutoff = new Date(now.getTime() - RECEIPT_RETENTION_DAYS * DAY_MS);
  const due = await prisma.paymentProof.findMany({
    where: { status: { not: "PENDING" }, reviewedAt: { lt: cutoff }, imageKey: { not: null } },
    select: { id: true, imageKey: true },
    take: 200,
  });
  let purged = 0;
  for (const proof of due) {
    await deleteReceipt(proof.imageKey!);
    await prisma.paymentProof.update({ where: { id: proof.id }, data: { imageKey: null, imagePurgedAt: now } });
    purged++;
  }
  return purged;
}
