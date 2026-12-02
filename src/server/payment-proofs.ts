import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteReceipt, isReceiptStorageConfigured, putReceipt, receiptUrl } from "@/lib/r2";
import { MAX_RECEIPT_BYTES, RECEIPT_RETENTION_DAYS, detectImageType } from "@/lib/subscriptions/receipts";
import { approveProofWith } from "@/lib/subscriptions/review";
import { isEmailVerified } from "@/server/account";
import { sendReceiptApprovedEmail, sendReceiptRejectedEmail } from "@/server/email";
import { grantYear } from "@/server/subscriptions";
import type { PendingProof } from "@/types/subscription";

const DAY_MS = 24 * 60 * 60 * 1000;

// ------------------------------------------------------------
// Student: upload
// ------------------------------------------------------------

export interface ProofInput {
  studyYearId: string;
  reference: string | null;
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
  const [year, residanat, pending] = await Promise.all([
    prisma.studyYear.findFirst({
      where: { id: input.studyYearId, isActive: true },
      select: { id: true, slug: true, name: true, priceDzd: true, unlocksAllYears: true },
    }),
    prisma.subscription.findFirst({
      where: { userId, expiresAt: { gt: now }, startsAt: { lte: now }, studyYear: { unlocksAllYears: true } },
      select: { id: true },
    }),
    prisma.paymentProof.findFirst({
      where: { userId, studyYearId: input.studyYearId, status: "PENDING" },
      select: { id: true },
    }),
  ]);
  if (!year) return { ok: false, reason: "year" };
  if (residanat && !year.unlocksAllYears) return { ok: false, reason: "included" };
  if (pending) return { ok: false, reason: "pending" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { ok: false, reason: "bad_type" };

  const key = `receipts/${year.slug}/${randomUUID()}.${type.ext}`;
  await putReceipt(key, bytes, type.mime);
  try {
    await prisma.paymentProof.create({
      data: {
        userId,
        studyYearId: year.id,
        amountDzd: year.priceDzd,
        imageKey: key,
        imageSha256: createHash("sha256").update(bytes).digest("hex"),
        reference: input.reference,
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
  return { ok: true, yearName: year.name };
}

// ------------------------------------------------------------
// Admin: queue, image, approve, reject
// ------------------------------------------------------------


export async function countPendingProofs(): Promise<number> {
  return prisma.paymentProof.count({ where: { status: "PENDING" } });
}

export async function listPendingProofs(): Promise<PendingProof[]> {
  const proofs = await prisma.paymentProof.findMany({
    where: { status: "PENDING" },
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
      studyYear: { select: { name: true, priceDzd: true } },
    },
  });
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
    yearName: p.studyYear.name,
    amountDzd: p.amountDzd,
    currentPriceDzd: p.studyYear.priceDzd,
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
    select: { user: { select: { email: true } }, studyYear: { select: { name: true } } },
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
        return tx.paymentProof.findUniqueOrThrow({ where: { id }, select: { userId: true, studyYearId: true } });
      },
      grant: (userId, studyYearId, id, at) => grantYear(tx, userId, studyYearId, { source: "RECEIPT", paymentProofId: id }, at),
      async audit(id, reviewer, expiresAt) {
        await tx.auditLog.create({
          data: {
            actorId: reviewer,
            action: "UPDATE",
            entityType: "payment_proof",
            entityId: id,
            before: { status: "PENDING" },
            after: { status: "APPROVED", subscriptionExpiresAt: expiresAt?.toISOString() ?? null },
          },
        });
      },
    }),
  );
  if (!result.ok) return false;

  const contact = await studentContact(proofId);
  if (contact?.user?.email && result.expiresAt) {
    await sendReceiptApprovedEmail(contact.user.email, contact.studyYear.name, result.expiresAt).catch((e) =>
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
    await tx.auditLog.create({
      data: {
        actorId: reviewerId,
        action: "UPDATE",
        entityType: "payment_proof",
        entityId: proofId,
        before: { status: "PENDING" },
        after: { status: "REJECTED", reason },
      },
    });
    return true;
  });
  if (!rejected) return false;

  const contact = await studentContact(proofId);
  if (contact?.user?.email) {
    await sendReceiptRejectedEmail(contact.user.email, contact.studyYear.name, reason).catch((e) =>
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
