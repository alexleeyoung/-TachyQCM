"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";

import type { FormState } from "@/actions/auth";
import { formatDate } from "@/lib/format";
import { fieldErrorsOf } from "@/lib/auth/validation";
import { RECEIPT_REVIEW_DELAY } from "@/lib/constants/payment";
import { MAX_RECEIPT_BYTES, receiptFormSchema } from "@/lib/subscriptions/receipts";
import { requireActiveUser } from "@/server/auth";
import { redeemCode } from "@/server/codes";
import { submitPaymentProof } from "@/server/payment-proofs";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { getActivation } from "@/server/subscription-notifications";

const RATE_LIMITED = "Trop de tentatives. Réessaie dans 15 minutes.";
const UNVERIFIED = "Confirme ton email pour activer une année.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Rate limit per user AND per IP: guessing codes from many accounts or many networks both hit a limit. */
async function allowed(bucket: "redeem-code" | "payment-proof", userId: string): Promise<boolean> {
  const ip = clientIp(await headers());
  const [byUser, byIp] = await Promise.all([rateLimit(bucket, `user:${userId}`), rateLimit(bucket, `ip:${ip}`)]);
  return byUser && byIp;
}

export async function redeemCodeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireActiveUser();
  const code = text(formData, "code");
  const values = { code };
  if (!(await allowed("redeem-code", user.id))) return { error: RATE_LIMITED, values };

  try {
    const result = await redeemCode(user.id, code);
    if (!result.ok) {
      if (result.reason === "format") return { fieldErrors: { code: ["Le code a le format TQ-XXX-XXXX-XXXX."] }, values };
      if (result.reason === "unverified") return { error: UNVERIFIED, values };
      return { error: "Code invalide, déjà utilisé ou expiré.", values };
    }
    // The shell (year switcher, sidebar) reads the subscriptions: refresh the whole route
    refresh();
    const until = formatDate(result.expiresAt.toISOString());
    // "3ème année · Oran activée": the code names its own faculty, which may not be this page's (S1)
    const year = `${result.yearName} · ${result.facultyName}`;
    // The success popup opens from the card (P4); its notification is already marked seen
    const activation = result.activationId ? await getActivation(user.id, result.activationId).catch(() => null) : null;
    return {
      message: result.renewed ? `${year} prolongée jusqu'au ${until} 🎉` : `${year} activée jusqu'au ${until} 🎉`,
      faculty: { slug: result.facultySlug, name: result.facultyName },
      ...(activation ? { activation } : {}),
    };
  } catch (error) {
    console.error("[redeem-code] failed", error);
    return { error: "L'activation a échoué. Réessaie.", values };
  }
}

const PROOF_ERRORS = {
  unverified: UNVERIFIED,
  unavailable: "Envoi de reçu indisponible pour le moment. Réessaie plus tard.",
  year: "Cette année n'est pas disponible.",
  included: "Tu as déjà accès à cette année : elle est incluse dans ton Résidanat ou dans ton abonnement d'une autre faculté.",
  pending: "Tu as déjà un reçu en attente pour cette année.",
  too_large: `La photo dépasse ${MAX_RECEIPT_BYTES / 1024 / 1024} Mo.`,
  bad_type: "Envoie une photo (JPEG, PNG ou WebP).",
  empty: "Ajoute la photo de ton reçu.",
} as const;

export async function submitProofAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireActiveUser();
  const values = { note: text(formData, "note"), paidOn: text(formData, "paidOn") };
  if (!(await allowed("payment-proof", user.id))) return { error: RATE_LIMITED, values };

  const parsed = receiptFormSchema.safeParse({ facultyYearId: text(formData, "facultyYearId"), ...values });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size === 0) return { fieldErrors: { receipt: [PROOF_ERRORS.empty] }, values };

  try {
    const result = await submitPaymentProof(user.id, parsed.data, file);
    if (!result.ok) {
      const message = PROOF_ERRORS[result.reason];
      return ["too_large", "bad_type", "empty"].includes(result.reason)
        ? { fieldErrors: { receipt: [message] }, values }
        : { error: message, values };
    }
    refresh();
    return { message: `Reçu envoyé pour ${result.yearName}. Vérification ${RECEIPT_REVIEW_DELAY}.` };
  } catch (error) {
    console.error("[payment-proof] failed", error);
    return { error: "L'envoi a échoué. Réessaie.", values };
  }
}
