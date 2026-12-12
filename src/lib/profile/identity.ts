// Comments part 6: how a person appears to others (comments, replies, notifications, profile
// cards and pages). One function so every place shows the same name and picture. Pure.

import { avatarColor } from "@/lib/avatar";
import { ANONYMOUS_NAME, displayName, nameInitials } from "@/lib/comments/rules";

export interface IdentitySource {
  id: string;
  /** Account name (registration or Google). */
  name: string | null;
  /** Name chosen in the profile settings; null = the account name. */
  displayName: string | null;
  /** Google photo. */
  image: string | null;
  /** Uploaded photo (public R2 key). */
  avatarKey: string | null;
  /** False = "Supprimer la photo": no Google photo either (initials). */
  showGooglePhoto: boolean;
  /** False = "Amine B." everywhere. */
  showFullName: boolean;
}

export interface PublicIdentity {
  name: string;
  initials: string;
  /** Uploaded photo, else the Google photo, else null (initials on `avatarClass`). */
  avatarUrl: string | null;
  avatarClass: string;
}

export const DELETED_USER_NAME = "Utilisateur supprimé";

/** Prisma `select` of the fields publicIdentity needs. */
export const IDENTITY_SELECT = {
  id: true,
  name: true,
  displayName: true,
  image: true,
  avatarKey: true,
  showGooglePhoto: true,
  showFullName: true,
} as const;

/** "Amine Benali" → "Amine B." (one word stays as it is). */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] ?? "";
  return `${words[0]} ${words[words.length - 1]![0]!.toUpperCase()}.`;
}

/** Public URL of a key of the public R2 bucket, or null when the bucket has no public URL. */
export function publicObjectUrl(key: string, base: string | undefined): string | null {
  return base ? `${base.replace(/\/$/, "")}/${key}` : null;
}

export function publicIdentity(u: IdentitySource, publicBase: string | undefined = process.env.NEXT_PUBLIC_R2_PUBLIC_URL): PublicIdentity {
  const full = displayName(u.displayName?.trim() ? u.displayName : u.name);
  const name = !u.showFullName && full !== ANONYMOUS_NAME ? shortName(full) : full;
  const uploaded = u.avatarKey ? publicObjectUrl(u.avatarKey, publicBase) : null;
  return {
    name,
    initials: full === ANONYMOUS_NAME ? nameInitials(null) : nameInitials(name),
    avatarUrl: uploaded ?? (u.showGooglePhoto && u.image ? u.image : null),
    avatarClass: avatarColor(u.id),
  };
}
