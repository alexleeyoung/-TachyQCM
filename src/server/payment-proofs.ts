import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { levelShort } from "@/lib/faculty/labels";
import { currentPrice } from "@/lib/faculty/price";
import { prisma } from "@/lib/prisma";
import { deleteReceipt, isReceiptStorageConfigured, putReceipt, receiptUrl } from "@/lib/r2";
import { MAX_RECEIPT_BYTES, RECEIPT_RETENTION_DAYS, detectImageType } from "@/lib/subscriptions/receipts";
import { approveProofWith } from "@/lib/subscriptions/review";
import { isEmailVerified } from "@/server/account";
import { writeAudit } from "@/server/audit";
import { sendReceiptApprovedEmail, sendReceiptRejectedEmail } from "@/server/email";
import { grantYear } from "@/server/subscriptions";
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
  // An active Résidanat of the SAME faculty already includes this year (F3)
  if (!year.studyYear.unlocksAllYears) {
    const residanat = await prisma.subscription.findFirst({
      where: {
        userId,
        expiresAt: { gt: now },
        startsAt: { lte: now },
        facultyYear: { facultyId: year.facultyId, studyYear: { unlocksAllYears: true } },
      },
      select: { id: true },
    });
    if (residanat) return { ok: false, reason: "included" };
  }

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

/** Pending receipts per faculty (filter chips of the queue), in picker order. */
export async function countPendingProofsByFaculty(): Promise<{ slug: string; name: string; count: number }[]> {
  const [faculties, groups] = await Promise.all([
    prisma.faculty.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, slug: true, name: true } }),
    prisma.$queryRaw<{ faculty_id: string; count: number }[]>`
      SELECT fy.faculty_id, COUNT(*)::int AS count
      FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
      WHERE p.status = 'PENDING'
      GROUP BY fy.faculty_id`,
  ]);
  return faculties.map((f) => ({ slug: f.slug, name: f.name, count: groups.find((g) => g.faculty_id === f.id)?.count ?? 0 }));
}

/** The queue, oldest first; `facultySlug` keeps one faculty's receipts. */
export async function listPendingProofs(facultySlug?: string): Promise<PendingProof[]> {
  const proofs = await prisma.paymentProof.findMany({
    where: { status: "PENDING", ...(facultySlug ? { facultyYear: { faculty: { slug: facultySlug } } } : {}) },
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
          faculty: { select: { name: true } },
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
    yearName: `${levelShort(p.facultyYear.studyYear)} · ${p.facultyYear.faculty.name}`,    amountDzd: p.amountDzd,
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

async function studentContact(proofId: string) {
  return prisma.paymentProof.findUnique({
    where: { id: proofId },
    select: {
      user: { select: { email: true } },
      facultyYear: { select: { faculty: { select: { slug: true } }, studyYear: { select: { name: true } } } },
    },
  });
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
      audit: (id, reviewer, expiresAt) =>
        writeAudit(tx, {
          actorId: reviewer,
          action: "UPDATE",
          entityType: "payment_proof",
          entityId: id,
          before: { status: "PENDING" },
          after: { status: "APPROVED", subscriptionExpiresAt: expiresAt?.toISOString() ?? null },
        }),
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
      before: { status: "PENDING" },
      after: { status: "REJECTED", reason },
    });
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
