"use server";

import { redirect } from "next/navigation";

import { createQcmSessionSchema, questionFiltersSchema } from "@/lib/validations/session";
import { requireUser } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { createQcmSession, previewQcmSession } from "@/server/sessions";
import type { ActionResult, PreviewResult } from "@/types/session";

const REFUSED = {
  year: "Cette année n'est pas accessible avec ton abonnement.",
  courses: "Un des cours choisis n'appartient pas à cette année. Recharge la page.",
  empty: "Aucune question ne correspond. Élargis les années ou ajoute des cours.",
} as const;

/** Live counter of the builder: exact number of questions, clinical cases complete. */
export async function previewQcmSessionAction(input: unknown): Promise<ActionResult<PreviewResult>> {
  const user = await requireUser();
  const parsed = questionFiltersSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Filtres invalides." };

  try {
    const result = await previewQcmSession(user.id, parsed.data);
    if (!result.ok) return { success: false, error: REFUSED[result.reason] };
    return { success: true, data: result.count };
  } catch (error) {
    console.error("[preview-session] failed", error);
    return { success: false, error: "Le comptage a échoué. Réessaie." };
  }
}

/** Creates the session, then opens it (redirect). Returns only on failure. */
export async function createQcmSessionAction(input: unknown): Promise<ActionResult<never>> {
  const user = await requireUser();
  const parsed = createQcmSessionSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Session invalide." };

  if (!(await rateLimit("create-session", `user:${user.id}`))) {
    return { success: false, error: "Trop de sessions créées. Réessaie dans une heure." };
  }

  let sessionId: string;
  try {
    const result = await createQcmSession(user.id, parsed.data);
    if (!result.ok) return { success: false, error: REFUSED[result.reason] };
    sessionId = result.sessionId;
  } catch (error) {
    console.error("[create-session] failed", error);
    return { success: false, error: "La création a échoué. Réessaie." };
  }
  // Outside try/catch: redirect() works by throwing
  redirect(`/sessions/${sessionId}`);
}
