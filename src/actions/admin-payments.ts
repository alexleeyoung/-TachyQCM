"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { adminAction } from "@/actions/admin/action";
import { AdminError } from "@/lib/admin/action-result";
import { rejectReceiptSchema, rejectionMessage } from "@/lib/subscriptions/receipts";
import { requirePermission } from "@/server/auth";
import { approvePaymentProof, getProofDetail, getProofImageUrl, rejectPaymentProof } from "@/server/payment-proofs";

// Receipts are money: admins only (sub admins are sent to their workspace by the permission check)

const proofIdSchema = z.string().trim().min(1).max(40);

const ALREADY_HANDLED = "Ce reçu a déjà été traité.";

export const approveProofAction = adminAction("payments.review", z.object({ proofId: proofIdSchema }), async ({ proofId }, admin) => {
  if (!(await approvePaymentProof(proofId, admin.id))) throw new AdminError(ALREADY_HANDLED);
  refresh();
  return null;
});

const rejectSchema = rejectReceiptSchema.refine((v) => v.reason !== "Autre" || v.details !== "", {
  path: ["details"],
  error: "Précise le motif.",
});

export const rejectProofAction = adminAction("payments.review", rejectSchema, async ({ proofId, reason, details }, admin) => {
  if (!(await rejectPaymentProof(proofId, admin.id, rejectionMessage(reason, details)))) throw new AdminError(ALREADY_HANDLED);
  refresh();
  return null;
});

/** Short-lived (5 min) URL of a receipt image, generated only after the admin check. */
export async function proofImageUrlAction(proofId: string): Promise<string | null> {
  await requirePermission("payments.review");
  const id = proofIdSchema.safeParse(proofId);
  if (!id.success) return null;
  return getProofImageUrl(id.data);
}

/** The history's detail sheet (image link included). */
export const proofDetailAction = adminAction("payments.review", z.object({ proofId: proofIdSchema }), async ({ proofId }) => {
  const detail = await getProofDetail(proofId);
  if (!detail) throw new AdminError("Reçu introuvable.");
  return detail;
});
