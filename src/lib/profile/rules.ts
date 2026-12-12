// Comments part 6: rules of the public profile (display name, bio, handle, rename lock, photo
// key, links). Pure: shared by the server, the settings form and the tests.

import { contentProblem, contentProblemText } from "@/lib/comments/rules";
import { facultyPath } from "@/lib/faculty/paths";

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 160;
/** A display name can be changed once every RENAME_DAYS days. */
export const RENAME_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const PROFILE_SETTINGS_PATH = "/settings/profile";

export type FieldCheck = { ok: true; value: string } | { ok: false; error: string };

const WHERE = "dans ton profil";

/** Lowercase, no accents, letters and digits only (to catch "É.q.u.i.p.e"). */
function squash(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Words a student's name may not contain: they would look like the team. */
const IMPERSONATION = ["tachyqcm", "admin", "equipe"];

export function cleanLine(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function checkDisplayName(raw: string): FieldCheck {
  const value = cleanLine(raw);
  if (value.length < DISPLAY_NAME_MIN) return { ok: false, error: `Ton nom doit faire au moins ${DISPLAY_NAME_MIN} caractères.` };
  if (value.length > DISPLAY_NAME_MAX) return { ok: false, error: `Ton nom ne peut pas dépasser ${DISPLAY_NAME_MAX} caractères.` };
  if (!/\p{L}/u.test(value)) return { ok: false, error: "Ton nom doit contenir au moins une lettre." };
  const problem = contentProblem(value);
  if (problem) return { ok: false, error: contentProblemText(problem, WHERE) };
  const squashed = squash(value);
  if (IMPERSONATION.some((w) => squashed.includes(w))) return { ok: false, error: "Ton nom ne peut pas contenir « TachyQCM », « Admin » ou « Équipe »." };
  return { ok: true, value };
}

/** Empty = no bio. */
export function checkBio(raw: string): FieldCheck {
  const value = cleanLine(raw);
  if (value.length > BIO_MAX) return { ok: false, error: `Ta bio ne peut pas dépasser ${BIO_MAX} caractères.` };
  const problem = value ? contentProblem(value) : null;
  if (problem) return { ok: false, error: contentProblemText(problem, WHERE) };
  return { ok: true, value };
}

/** When the display name may change again, or null when it may change now. */
export function nextRenameAt(changedAt: Date | string | null, now: Date | number): Date | null {
  if (!changedAt) return null;
  const next = new Date(new Date(changedAt).getTime() + RENAME_DAYS * DAY_MS);
  return next.getTime() > (typeof now === "number" ? now : now.getTime()) ? next : null;
}

// ------------------------------------------------------------
// Handle: the profile's URL id, never the user id or the email
// ------------------------------------------------------------

export const HANDLE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const HANDLE_SUFFIX = 6;
const HANDLE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * "Amine Benali" + "7k2p9x" → "amine-7k2p9x". Only the first name: a student who turns off
 * their full name doesn't keep it in the URL.
 */
export function makeHandle(name: string | null, suffix: string): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  const slug = first
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20)
    .replace(/-+$/, "");
  return `${slug || "etudiant"}-${suffix}`;
}

export function isHandle(raw: string): boolean {
  return raw.length >= 3 && raw.length <= 40 && HANDLE_RE.test(raw);
}

// ------------------------------------------------------------
// Photo key and links
// ------------------------------------------------------------

/** `avatars/<userId>/<sha256>.webp`: a new key for every new photo (no stale CDN copy). */
export function avatarKeyFor(userId: string, sha256: string, ext: "png" | "webp"): string {
  return `avatars/${userId}/${sha256}.${ext}`;
}

export function profilePath(facultySlug: string, handle: string): string {
  return facultyPath(facultySlug, `/profil/${handle}`);
}

export function adminUserPath(userId: string): string {
  return `/admin/users/${userId}`;
}

/** "Membre depuis sept. 2026" */
export function memberSinceText(createdAt: Date | string): string {
  const month = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "Africa/Algiers" }).format(new Date(createdAt));
  return `Membre depuis ${month}`;
}

/** First line of the bio (the card shows only that). */
export function bioFirstLine(bio: string | null): string | null {
  const line = (bio ?? "").split("\n")[0]?.trim();
  return line || null;
}
