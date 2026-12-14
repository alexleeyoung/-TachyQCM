"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { CONTINUE_PATH, facultyPath } from "@/lib/faculty/paths";
import { favoriteTargetSchema, favoritesSessionSchema, restoreFavoriteSchema } from "@/lib/validations/favorites";
import { assertActiveSession, requireActiveUser, requireUser } from "@/server/auth";
import { getFacultyBySlug, getFacultySlugOfYear } from "@/server/faculties";
import { createFavoritesSession, getFavoriteDetail, removeFavorite, restoreFavorite } from "@/server/favorites";
import { rateLimit } from "@/server/rate-limit";
import type { FavoriteDetail } from "@/types/favorites";
import type { ActionResult } from "@/types/session";

const GENERIC = "Une erreur est survenue. Réessaie.";
const TOO_MANY = "Trop d'actions d'un coup. Réessaie dans quelques minutes.";

/** The question opened inline (read only: no active-session check, like the player's reads). */
export async function favoriteDetailAction(input: unknown): Promise<ActionResult<FavoriteDetail>> {
  const user = await requireUser();
  const parsed = favoriteTargetSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Question introuvable." };
  try {
    const faculty = await getFacultyBySlug(parsed.data.facultySlug);
    if (!faculty) return { success: false, error: "Question introuvable." };
    const result = await getFavoriteDetail(user.id, faculty.id, parsed.data.questionId);
    if (!result.ok) return { success: false, error: "Cette question n'est plus dans tes favoris." };
    return { success: true, data: result.detail };
  } catch (error) {
    console.error("[favorites:detail] failed", error);
    return { success: false, error: GENERIC };
  }
}

/** Writes: a session replaced on another device is signed out first. */
async function writer(): Promise<{ id: string } | null> {
  const user = await requireUser();
  const [allowed] = await Promise.all([rateLimit("player", `user:${user.id}`), assertActiveSession(user)]);
  return allowed ? user : null;
}

export async function removeFavoriteAction(input: unknown): Promise<ActionResult<{ createdAt: string | null }>> {
  const parsed = z.object({ questionId: favoriteTargetSchema.shape.questionId }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Question introuvable." };
  const user = await writer();
  if (!user) return { success: false, error: TOO_MANY };
  try {
    const { createdAt } = await removeFavorite(user.id, parsed.data.questionId);
    return { success: true, data: { createdAt: createdAt?.toISOString() ?? null } };
  } catch (error) {
    console.error("[favorites:remove] failed", error);
    return { success: false, error: GENERIC };
  }
}

export async function restoreFavoriteAction(input: unknown): Promise<ActionResult<null>> {
  const parsed = restoreFavoriteSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Question introuvable." };
  const user = await writer();
  if (!user) return { success: false, error: TOO_MANY };
  try {
    const result = await restoreFavorite(user.id, { questionId: parsed.data.questionId, createdAt: new Date(parsed.data.createdAt) });
    return result.ok ? { success: true, data: null } : { success: false, error: "Cette question n'est plus disponible." };
  } catch (error) {
    console.error("[favorites:restore] failed", error);
    return { success: false, error: GENERIC };
  }
}

const SESSION_REFUSED = {
  year: "Cette année n'est pas accessible avec ton abonnement.",
  courses: "Tes favoris ont changé. Recharge la page.",
  empty: "Aucune question en favori ne correspond à ces filtres.",
} as const;

/** "Réviser mes favoris": creates the session, then opens it (redirect). Returns only on failure. */
export async function createFavoritesSessionAction(input: unknown): Promise<ActionResult<never>> {
  const user = await requireActiveUser();
  const parsed = favoritesSessionSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Filtres invalides." };
  if (!(await rateLimit("create-session", `user:${user.id}`))) {
    return { success: false, error: "Trop de sessions créées. Réessaie dans une heure." };
  }

  let sessionId: string;
  try {
    const result = await createFavoritesSession(user.id, parsed.data);
    if (!result.ok) return { success: false, error: SESSION_REFUSED[result.reason] };
    sessionId = result.sessionId;
  } catch (error) {
    console.error("[favorites:session] failed", error);
    return { success: false, error: "La création a échoué. Réessaie." };
  }
  // Outside try/catch: redirect() works by throwing
  const slug = await getFacultySlugOfYear(parsed.data.yearId);
  redirect(slug ? facultyPath(slug, `/sessions/${sessionId}`) : CONTINUE_PATH);
}
