"use server";

import { redirect } from "next/navigation";

import {
  createExamSessionSchema,
  createQcmSessionSchema,
  examMistakesSchema,
  questionFiltersSchema,
} from "@/lib/validations/session";
import { CONTINUE_PATH, facultyPath } from "@/lib/faculty/paths";
import { requireActiveUser, requireUser } from "@/server/auth";
import { getFacultySlugOfYear } from "@/server/faculties";
import { rateLimit } from "@/server/rate-limit";
import { createExamMistakesSession, createExamSession, createQcmSession, previewQcmSession } from "@/server/sessions";
import type { ActionResult, PreviewResult } from "@/types/session";

/** The new session in its faculty (the year was checked by the service). */
async function sessionPath(yearId: string, sessionId: string): Promise<string> {
  const slug = await getFacultySlugOfYear(yearId);
  return slug ? facultyPath(slug, `/sessions/${sessionId}`) : CONTINUE_PATH;
}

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
  const user = await requireActiveUser();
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
  redirect(await sessionPath(parsed.data.filters.yearId, sessionId));
}

const EXAM_REFUSED = {
  year: REFUSED.year,
  exams: "Un des examens choisis n'appartient pas à cette année. Recharge la page.",
  empty: "Aucune question publiée dans ces examens.",
} as const;

/** "Session par examen": creates the session, then opens it (redirect). Returns only on failure. */
export async function createExamSessionAction(input: unknown): Promise<ActionResult<never>> {
  const user = await requireActiveUser();
  const parsed = createExamSessionSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Session invalide." };

  if (!(await rateLimit("create-session", `user:${user.id}`))) {
    return { success: false, error: "Trop de sessions créées. Réessaie dans une heure." };
  }

  let sessionId: string;
  try {
    const result = await createExamSession(user.id, parsed.data);
    if (!result.ok) return { success: false, error: EXAM_REFUSED[result.reason] };
    sessionId = result.sessionId;
  } catch (error) {
    console.error("[create-exam-session] failed", error);
    return { success: false, error: "La création a échoué. Réessaie." };
  }
  redirect(await sessionPath(parsed.data.yearId, sessionId));
}

const MISTAKES_REFUSED = {
  ...EXAM_REFUSED,
  exams: "Cet examen n'appartient pas à cette année. Recharge la page.",
  empty: "Plus aucune erreur dans cet examen : bravo !",
} as const;

/** "Refaire mes erreurs" of one exam: creates the session, then opens it. Returns only on failure. */
export async function createExamMistakesSessionAction(input: unknown): Promise<ActionResult<never>> {
  const user = await requireActiveUser();
  const parsed = examMistakesSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Examen invalide." };

  if (!(await rateLimit("create-session", `user:${user.id}`))) {
    return { success: false, error: "Trop de sessions créées. Réessaie dans une heure." };
  }

  let sessionId: string;
  try {
    const result = await createExamMistakesSession(user.id, parsed.data);
    if (!result.ok) return { success: false, error: MISTAKES_REFUSED[result.reason] };
    sessionId = result.sessionId;
  } catch (error) {
    console.error("[create-mistakes-session] failed", error);
    return { success: false, error: "La création a échoué. Réessaie." };
  }
  redirect(await sessionPath(parsed.data.yearId, sessionId));
}
