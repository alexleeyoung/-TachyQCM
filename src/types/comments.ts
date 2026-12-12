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
  mine: boolean;
  /** ISO dates. */
  createdAt: string;
  editedAt: string | null;
  author: CommentAuthor;
}

export interface CommentPage {
  comments: CommentView[];
  nextCursor: string | null;
  /** Comments of the question (not deleted). */
  total: number;
}

export interface ListCommentsInput {
  sessionId: string;
  questionId: string;
  sort: CommentSort;
  cursor: string | null;
}
