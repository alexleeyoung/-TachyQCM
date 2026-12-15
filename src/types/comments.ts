// Comments under a question (comments part 1). What the student's browser receives: never the
// author's id or email.

import type { CommentSort } from "@/lib/comments/rules";
import type { CommentBadges } from "@/lib/comments/thread";

export interface CommentAuthor {
  /** Profile URL id (part 6); null = no profile to open (placeholder, deleted account). */
  handle: string | null;
  /** Display name (part 6), "Amine B." when the full name is off. */
  name: string;
  initials: string;
  /** Uploaded photo, else Google photo, else null (initials shown). */
  avatarUrl: string | null;
  /** Avatar color classes, derived on the server from the author's id. */
  avatarClass: string;
  /** "3A", "Résidanat": highest running level in the question's faculty; null for staff or without one. */
  level: string | null;
  /**
   * Cross-faculty part 2: "Oran" when the author has no level here and their home faculty (first
   * subscription) is another one: shown as "Visiteur · Oran". Null for staff and students at home.
   */
  visitor: string | null;
}

export interface CommentView {
  id: string;
  body: string;
  upCount: number;
  votedByMe: boolean;
  /** The viewer already sent an alert on it ("Déjà signalé"). */
  reportedByMe: boolean;
  mine: boolean;
  /** ISO dates. */
  createdAt: string;
  editedAt: string | null;
  /**
   * Comments part 2, only ever not "visible" for its author: "pending" = hidden by the alerts,
   * waiting for a moderator; "removed" = hidden or deleted by a moderator.
   * "deleted" (part 3): a top-level comment that is gone but still has replies, shown to everyone
   * as "Commentaire supprimé" with no text and no author.
   */
  status: "visible" | "pending" | "removed" | "deleted";
  /** Reason code chosen by the moderator ("removed" only). */
  removedReason: string | null;
  author: CommentAuthor;
  // Comments part 3
  /** Null for a top-level comment. */
  parentId: string | null;
  /** Public replies (top-level comments only). */
  replyCount: number;
  /** "📌 Épinglé par l'équipe", shown first. */
  pinned: boolean;
  /** Part 4: "Contributeur", "Contributeur confirmé", "Référence" (▲ received in the faculty); null for staff. */
  reputation: string | null;
  badges: CommentBadges;
  /** ISO date of the correction change this comment predates, or null. */
  beforeCorrection: string | null;
}

/** Part 5: one of a question's most useful comments, read-only in the editor and the reports inbox. */
export interface StaffTopComment {
  id: string;
  body: string;
  upCount: number;
  replyCount: number;
  /** ISO */
  createdAt: string;
  authorName: string;
  pinned: boolean;
}

/** Part 5: what the content team sees of a question's comments. */
export interface StaffCommentsSummary {
  /** Comments and replies everyone sees. */
  total: number;
  /** Top 5 by ▲ (the pinned one first). */
  top: StaffTopComment[];
}

export interface ReplyPage {
  replies: CommentView[];
  nextCursor: string | null;
}

export interface ListRepliesInput {
  sessionId: string;
  parentId: string;
  cursor: string | null;
}

export interface CommentPage {
  comments: CommentView[];
  nextCursor: string | null;
  /** Comments everyone sees on the question. */
  total: number;
  /** Staff who may moderate this question's comments get Masquer / Supprimer in the ⋮ menu. */
  canModerate: boolean;
  /** ISO: the viewer can't post until then (null = not banned). */
  bannedUntil: string | null;
  /** Discussion page (part 4): the thread put first, and the reply to highlight in it. */
  focus: { rootId: string; replyId: string | null } | null;
}

export interface ListCommentsInput {
  sessionId: string;
  questionId: string;
  sort: CommentSort;
  cursor: string | null;
  focusId?: string | null;
}
