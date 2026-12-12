// Comments under a question (comments part 1). What the student's browser receives: never the
// author's id or email.

import type { CommentSort } from "@/lib/comments/rules";

export interface CommentAuthor {
  name: string;
  initials: string;
  /** Google photo, or null (initials shown). */
  image: string | null;
  /** Avatar color classes, derived on the server from the author's id. */
  avatarClass: string;
  /** "3A", "Résidanat": highest running level in the question's faculty; null for staff or without one. */
  level: string | null;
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
   */
  status: "visible" | "pending" | "removed";
  /** Reason code chosen by the moderator ("removed" only). */
  removedReason: string | null;
  author: CommentAuthor;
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
}

export interface ListCommentsInput {
  sessionId: string;
  questionId: string;
  sort: CommentSort;
  cursor: string | null;
}
