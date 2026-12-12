import { z } from "zod";

import { REPORT_MESSAGE_MAX } from "@/lib/comments/moderation";
import { PROFILE_MODERATIONS, PROFILE_REPORT_REASONS } from "@/lib/profile/moderation";
import { isHandle } from "@/lib/profile/rules";

// Comments part 6. The name and bio rules run in the service (checkDisplayName / checkBio), so the
// form and the server give the same message. Zod only bounds the raw input.

const facultySlug = z.string().trim().min(1).max(60);
const handle = z.string().trim().refine(isHandle, { error: "Profil introuvable." });

export const profileCardSchema = z.object({ faculty: facultySlug, handle });

export const profileCommentsSchema = z.object({
  faculty: facultySlug,
  handle,
  sort: z.enum(["top", "recent"]),
  cursor: z.string().max(120).nullable(),
});

export const updateProfileSchema = z.object({
  displayName: z.string().max(200, { error: "Ton nom est trop long." }),
  bio: z.string().max(1000, { error: "Ta bio est trop longue." }),
  showFullName: z.boolean(),
});

export const removeAvatarSchema = z.object({ mode: z.enum(["google", "none"]) });

export const reportProfileSchema = z.object({
  faculty: facultySlug,
  handle,
  reason: z.enum(PROFILE_REPORT_REASONS, { error: "Choisis un motif." }),
  message: z
    .string()
    .trim()
    .max(REPORT_MESSAGE_MAX, { error: `Ton message fait au plus ${REPORT_MESSAGE_MAX} caractères.` })
    .nullable()
    .transform((m) => m || null),
});

/** Staff (facultyAction reads `faculty` itself). */
export const moderateProfileSchema = z.object({ handle, action: z.enum(PROFILE_MODERATIONS) });
