// /settings/profile: a photo chosen or removed waits for "Enregistrer"; this says what the
// avatar shows meanwhile.

import type { MyProfile } from "@/types/profile";

/** Not saved yet: a new upload (prepared in the browser), the Google photo, or initials. */
export type PendingPhoto = { kind: "upload"; file: File; previewUrl: string } | { kind: "google" } | { kind: "none" } | null;

type PhotoState = Pick<MyProfile, "avatarUrl" | "googleImage">;

/** Picture shown in the form and the comment preview while the photo waits. */
export function shownAvatarUrl(profile: PhotoState, pending: PendingPhoto): string | null {
  if (!pending) return profile.avatarUrl;
  if (pending.kind === "upload") return pending.previewUrl;
  return pending.kind === "google" ? profile.googleImage : null;
}

const GOOGLE_PHOTO = /^https:\/\/lh\d+\.googleusercontent\.com\//;

/**
 * Picture for the full-screen viewer: Google stores a 96px photo ("…=s96-c"); ask for a
 * larger one. Other links (uploads, local previews) are already full size.
 */
export function fullSizePhotoUrl(url: string, size = 512): string {
  if (!GOOGLE_PHOTO.test(url)) return url;
  return /=s\d+(-c)?$/.test(url) ? url.replace(/=s\d+(-c)?$/, `=s${size}-c`) : `${url}=s${size}-c`;
}
