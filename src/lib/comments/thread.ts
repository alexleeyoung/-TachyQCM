// Comments part 3: replies (one level), team badges, pinned comment and the "avant la
// correction" tag. Pure: shared by the server, the client and the tests.

import { formatShortDate } from "@/lib/format";

/** Replies loaded per page under a comment (oldest first). */
export const REPLIES_PAGE = 5;

// ------------------------------------------------------------
// One level only
// ------------------------------------------------------------

/**
 * Where a reply attaches: replying to a reply attaches to that reply's parent, so a thread never
 * gets a second level.
 */
export function threadOf(target: { id: string; parentId: string | null }): string {
  return target.parentId ?? target.id;
}

/** "Amine Benali" → "@Amine B. " (prefilled when replying to a reply). */
export function mentionOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const first = words[0]!;
  const last = words.length > 1 ? ` ${words[words.length - 1]![0]!.toUpperCase()}.` : "";
  return `@${first}${last} `;
}

/** "Voir les 4 réponses" / "Voir la réponse" / "Voir 3 autres réponses". */
export function repliesLabel(count: number, loaded: number): string {
  const left = count - loaded;
  if (loaded > 0) return left === 1 ? "Voir 1 autre réponse" : `Voir ${left} autres réponses`;
  return count === 1 ? "Voir la réponse" : `Voir les ${count} réponses`;
}

// ------------------------------------------------------------
// Badges
// ------------------------------------------------------------

export interface BadgeAuthor {
  id: string;
  role: string;
  /** Faculties of a sub admin's StaffFaculty rows (ignored for other roles). */
  staffFacultyIds: readonly string[];
}

export interface CommentBadges {
  /** "Équipe TachyQCM": an admin, or a sub admin of the question's faculty. */
  team: boolean;
  /** "Auteur de la question": the question's createdById. */
  questionAuthor: boolean;
}

export function badgeFor(author: BadgeAuthor, question: { createdById: string | null }, facultyId: string): CommentBadges {
  const team = author.role === "ADMIN" || (author.role === "SUB_ADMIN" && author.staffFacultyIds.includes(facultyId));
  return { team, questionAuthor: question.createdById !== null && question.createdById === author.id };
}

// ------------------------------------------------------------
// "Avant la modification de la correction"
// ------------------------------------------------------------

/** Posted before the latest change of the correct options (a comment may defend the old answer). */
export function isBeforeCorrection(commentAt: Date | string, changedAt: Date | string | null | undefined): boolean {
  if (!changedAt) return false;
  return new Date(commentAt).getTime() < new Date(changedAt).getTime();
}

export function beforeCorrectionText(changedAt: string): string {
  return `Avant la modification de la correction (${formatShortDate(changedAt)})`;
}

export const PINNED_TEXT = "Épinglé par l'équipe";
export const DELETED_PLACEHOLDER = "Commentaire supprimé";
