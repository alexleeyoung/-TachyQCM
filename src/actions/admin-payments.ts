"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/actions/auth";
import { fieldErrorsOf } from "@/lib/auth/validation";
import { rejectReceiptSchema, rejectionMessage } from "@/lib/subscriptions/receipts";
import { requireRole } from "@/server/auth";
import { approvePaymentProof, getProofImageUrl, rejectPaymentProof } from "@/server/payment-proofs";

const proofIdSchema = z.string().trim().min(1).max(40);

/** Receipts are money: admins only (sub admins can't review them). */
export async function approveProofAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const id = proofIdSchema.safeParse(formData.get("proofId"));
  if (!id.success) return { error: "Reçu introuvable." };
  try {
    const approved = await approvePaymentProof(id.data, admin.id);
    if (!approved) return { error: "Ce reçu a déjà été traité." };
    refresh();
    return { message: "Reçu approuvé : l'année est activée." };
  } catch (error) {
    console.error("[admin-payments] approve failed", error);
    return { error: "L'approbation a échoué. Réessaie." };
  }
}

export async function rejectProofAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const parsed = rejectReceiptSchema.safeParse({
    proofId: formData.get("proofId"),
    reason: formData.get("reason"),
    details: formData.get("details") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  if (parsed.data.reason === "Autre" && !parsed.data.details) {
    return { fieldErrors: { details: ["Précise le motif."] } };
  }
  try {
    const rejected = await rejectPaymentProof(
      parsed.data.proofId,
      admin.id,
      rejectionMessage(parsed.data.reason, parsed.data.details),
    );
    if (!rejected) return { error: "Ce reçu a déjà été traité." };
    refresh();
    return { message: "Reçu refusé. L'étudiant a été prévenu." };
  } catch (error) {
    console.error("[admin-payments] reject failed", error);
    return { error: "Le refus a échoué. Réessaie." };
  }
}

/** Short-lived (5 min) URL of a receipt image, generated only after the admin check. */
export async function proofImageUrlAction(proofId: string): Promise<string | null> {
  await requireRole("ADMIN");
  const id = proofIdSchema.safeParse(proofId);
  if (!id.success) return null;
  return getProofImageUrl(id.data);
}
