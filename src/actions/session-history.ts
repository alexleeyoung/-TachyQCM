"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { facultyPath } from "@/lib/faculty/paths";
import { RESTART_LOCKED } from "@/lib/sessions/history";
import { renameSessionSchema, restartSessionSchema, sessionIdSchema } from "@/lib/validations/session-history";
import { requireActiveUser } from "@/server/auth";
import { getFacultyBySlug } from "@/server/faculties";
import { rateLimit } from "@/server/rate-limit";
import { deleteSession, renameSession, restartSession } from "@/server/session-history";
import type { ActionResult } from "@/types/session";

const GENERIC = "Une erreur est survenue. Réessaie.";
const NOT_FOUND = "Cette session n'existe plus. Recharge la page.";
const TOO_MANY = "Trop d'actions d'un coup. Réessaie dans quelques minutes.";

/** The faculty of the URL (the services check the session belongs to it). */
async function facultyIdOf(slug: string): Promise<string | null> {
  const faculty = await getFacultyBySlug(slug);
  return faculty?.id ?? null;
}

/** Renommer (name only): returns the final name, deduped against the student's other sessions. */
export async function renameSessionAction(input: unknown): Promise<ActionResult<{ name: string }>> {
  const user = await requireActiveUser();
  const parsed = renameSessionSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Nom invalide." };
  if (!(await rateLimit("session-manage", `user:${user.id}`))) return { success: false, error: TOO_MANY };

  try {
    const facultyId = await facultyIdOf(parsed.data.facultySlug);
    if (!facultyId) return { success: false, error: NOT_FOUND };
    const { sessionId, name, expectedName } = parsed.data;
    const result = await renameSession(user.id, facultyId, sessionId, name, expectedName);
    if (!result.ok) {
      return { success: false, error: result.reason === "stale" ? "Cette session a été modifiée entre-temps. Recharge la page." : NOT_FOUND };
    }
    refresh();
    return { success: true, data: { name: result.name } };
  } catch (error) {
    console.error("[session-history:rename] failed", error);
    return { success: false, error: GENERIC };
  }
}

/** Supprimer: the session, its answers and filter rows; course statistics are kept. */
export async function deleteSessionAction(input: unknown): Promise<ActionResult<null>> {
  const user = await requireActiveUser();
  const parsed = sessionIdSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: NOT_FOUND };
  if (!(await rateLimit("session-manage", `user:${user.id}`))) return { success: false, error: TOO_MANY };

  try {
    const facultyId = await facultyIdOf(parsed.data.facultySlug);
    if (!facultyId) return { success: false, error: NOT_FOUND };
    const result = await deleteSession(user.id, facultyId, parsed.data.sessionId);
    if (!result.ok) return { success: false, error: NOT_FOUND };
    refresh();
    return { success: true, data: null };
  } catch (error) {
    console.error("[session-history:delete] failed", error);
    return { success: false, error: GENERIC };
  }
}

const RESTART_REFUSED = {
  "not-found": NOT_FOUND,
  locked: RESTART_LOCKED,
  empty: "Aucune question à refaire : elles ont toutes été retirées depuis.",
} as const;

/** Nouvelle tentative: creates the new session, then opens it at question 1. Returns only on failure. */
export async function restartSessionAction(input: unknown): Promise<ActionResult<never>> {
  const user = await requireActiveUser();
  const parsed = restartSessionSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: NOT_FOUND };
  if (!(await rateLimit("create-session", `user:${user.id}`))) {
    return { success: false, error: "Trop de sessions créées. Réessaie dans une heure." };
  }

  let sessionId: string;
  try {
    const facultyId = await facultyIdOf(parsed.data.facultySlug);
    if (!facultyId) return { success: false, error: NOT_FOUND };
    const result = await restartSession(user.id, facultyId, parsed.data.sessionId, parsed.data.variant);
    if (!result.ok) {
      const subset = result.reason === "empty" && parsed.data.variant !== "all";
      return { success: false, error: subset ? "Aucune de ces questions n'est encore disponible." : RESTART_REFUSED[result.reason] };
    }
    sessionId = result.sessionId;
  } catch (error) {
    console.error("[session-history:restart] failed", error);
    return { success: false, error: "La création a échoué. Réessaie." };
  }
  // Outside try/catch: redirect() works by throwing. The service checked the session is in this faculty.
  redirect(facultyPath(parsed.data.facultySlug, `/sessions/${sessionId}`));
}
