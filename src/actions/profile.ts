"use server";

import type { z } from "zod";

import {
  profileCardSchema,
  profileCommentsSchema,
  removeAvatarSchema,
  reportProfileSchema,
  updateProfileSchema,
} from "@/lib/validations/profile";
import { requireActiveUser, requireUser, type SessionUser } from "@/server/auth";
import { getFacultyBySlug } from "@/server/faculties";
import {
  getProfileCard,
  getProfileComments,
  removeAvatar,
  reportProfile,
  updateProfile,
  uploadAvatar,
  type ProfileOutcome,
} from "@/server/profiles";
import { rateLimit, type RateLimitBucket } from "@/server/rate-limit";
import type { MyProfile, ProfileCard, ProfileCommentPage } from "@/types/profile";

// Public profiles (comments part 6): the card and "Voir plus" (reads), my profile and reports
// (writes: one device at a time, rate-limited).

export type ProfileResult<T> = { success: true; data: T } | { success: false; error: string };

const NOT_FOUND = "Ce profil n'est pas disponible.";
const RATE_LIMITED = "Trop d'actions d'un coup. Réessaie dans quelques minutes.";
const ERROR = "Une erreur est survenue. Réessaie.";

async function guarded<S extends z.ZodType, D>(
  schema: S,
  input: unknown,
  bucket: RateLimitBucket,
  writes: boolean,
  task: (user: SessionUser, data: z.infer<S>) => Promise<ProfileResult<D>>,
): Promise<ProfileResult<D>> {
  const user = writes ? await requireActiveUser() : await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  if (!(await rateLimit(bucket, `user:${user.id}`))) return { success: false, error: RATE_LIMITED };
  try {
    return await task(user, parsed.data);
  } catch (error) {
    console.error(`[profile:${bucket}] failed`, error);
    return { success: false, error: ERROR };
  }
}

const fromOutcome = (o: ProfileOutcome): ProfileResult<MyProfile> => (o.ok ? { success: true, data: o.profile } : { success: false, error: o.error });

export async function profileCardAction(input: unknown): Promise<ProfileResult<ProfileCard>> {
  return guarded(profileCardSchema, input, "player", false, async (user, data) => {
    const faculty = await getFacultyBySlug(data.faculty);
    const card = faculty ? await getProfileCard(user, faculty.id, data.handle) : null;
    return card ? { success: true, data: card } : { success: false, error: NOT_FOUND };
  });
}

export async function profileCommentsAction(input: unknown): Promise<ProfileResult<ProfileCommentPage>> {
  return guarded(profileCommentsSchema, input, "player", false, async (user, data) => {
    const faculty = await getFacultyBySlug(data.faculty);
    const page = faculty ? await getProfileComments(user, faculty.id, data.handle, { sort: data.sort, cursor: data.cursor }) : null;
    return page ? { success: true, data: page } : { success: false, error: NOT_FOUND };
  });
}

export async function updateProfileAction(input: unknown): Promise<ProfileResult<MyProfile>> {
  return guarded(updateProfileSchema, input, "profile", true, async (user, data) => fromOutcome(await updateProfile(user.id, data)));
}

export async function removeAvatarAction(input: unknown): Promise<ProfileResult<MyProfile>> {
  return guarded(removeAvatarSchema, input, "profile", true, async (user, data) => fromOutcome(await removeAvatar(user.id, data.mode)));
}

/** A file, so FormData. */
export async function uploadAvatarAction(formData: FormData): Promise<ProfileResult<MyProfile>> {
  const user = await requireActiveUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { success: false, error: "Choisis une photo." };
  if (!(await rateLimit("profile", `user:${user.id}`))) return { success: false, error: RATE_LIMITED };
  try {
    return fromOutcome(await uploadAvatar(user.id, new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    console.error("[profile:upload] failed", error);
    return { success: false, error: ERROR };
  }
}

/** "Signaler le profil": same daily limit as comment alerts. */
export async function reportProfileAction(input: unknown): Promise<ProfileResult<{ already: boolean }>> {
  return guarded(reportProfileSchema, input, "comment-report", true, async (user, data) => {
    const faculty = await getFacultyBySlug(data.faculty);
    if (!faculty) return { success: false, error: NOT_FOUND };
    const outcome = await reportProfile(user, faculty.id, { handle: data.handle, reason: data.reason, message: data.message });
    if (!outcome.ok) return { success: false, error: outcome.reason === "own" ? "Tu ne peux pas signaler ton propre profil." : NOT_FOUND };
    return { success: true, data: { already: outcome.already } };
  });
}
