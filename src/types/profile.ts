// Comments part 6: public profiles. What a visitor's browser receives: never the user id (except
// for admins' "Ouvrir dans l'admin" link) nor the email.

import type { CommentSort } from "@/lib/comments/rules";

export interface ProfileIdentity {
  handle: string;
  name: string;
  initials: string;
  avatarUrl: string | null;
  avatarClass: string;
}

/** The small card opened from a comment's name or picture. */
export interface ProfileCard extends ProfileIdentity {
  /** "3A · Alger", or the faculty name alone (staff, no running level). */
  levelLine: string;
  /** "Membre depuis sept. 2026" */
  memberSince: string;
  reputation: string | null;
  team: boolean;
  upsReceived: number;
  comments: number;
  bioLine: string | null;
  mine: boolean;
  /** Admins only: `/admin/users/[id]`. */
  adminHref: string | null;
}

export interface ProfileStats {
  comments: number;
  ups: number;
  repliesReceived: number;
  bestUps: number;
}

/** One of the person's comments or replies on their profile. */
export interface ProfileComment {
  id: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  examLabel: string;
  /** Null when the visitor isn't corrected on the question yet (never sent to the browser). */
  body: string | null;
  upCount: number;
  replyCount: number;
  isReply: boolean;
  /** Owner only: hidden by the alerts or by the team ("Masqué"). */
  hidden: boolean;
  /** ISO */
  createdAt: string;
  /** Discussion page on that comment; null when not corrected. */
  href: string | null;
}

export interface ProfileCommentPage {
  items: ProfileComment[];
  nextCursor: string | null;
}

export interface ProfilePage extends ProfileCard {
  bio: string | null;
  stats: ProfileStats;
  firstPage: ProfileCommentPage;
  sort: CommentSort;
  /** Staff of this faculty: Retirer la photo / Réinitialiser le nom / Effacer la bio. */
  canModerate: boolean;
  hasUploadedPhoto: boolean;
  /** The viewer already sent an open report on this profile. */
  reportedByMe: boolean;
}

/** Inbox "Profils" tab (staff): a profile with its open reports. */
export interface ReportedProfile extends ProfileIdentity {
  displayName: string | null;
  bio: string | null;
  /** A picture others see (uploaded or Google). */
  hasPhoto: boolean;
  reasons: Partial<Record<"PHOTO" | "NAME" | "BIO" | "OTHER", number>>;
  /** ISO: oldest open report. */
  oldestAt: string;
  reports: { id: string; reason: string; message: string | null; createdAt: string; reporterName: string }[];
}

/** /settings/profile */
export interface MyProfile {
  handle: string | null;
  accountName: string | null;
  displayName: string | null;
  /** ISO: the display name can't change before then (null = now). */
  renameAt: string | null;
  bio: string | null;
  showFullName: boolean;
  showGooglePhoto: boolean;
  avatarUrl: string | null;
  googleImage: string | null;
  hasUploadedPhoto: boolean;
  avatarClass: string;
  /** Public bucket set up: photo upload possible. */
  uploadsEnabled: boolean;
}
