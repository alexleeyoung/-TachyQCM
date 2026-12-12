// Read-only discussion page and "Mes commentaires" (comments part 4).

import type { CaseInfo } from "@/lib/sessions/map";
import type { PlayerQuestion } from "@/types/player";

export interface DiscussionData {
  /** The session the student was corrected in: the comments reuse its access checks. */
  sessionId: string;
  question: PlayerQuestion;
  /** Questions in that session (header "Question 04 / 20"). */
  total: number;
  caseInfo: CaseInfo | null;
  /** Player link to that question in its session. */
  sessionHref: string;
  sessionName: string;
}

export type DiscussionOutcome =
  | { status: "ok"; data: DiscussionData }
  | { status: "not-found" }
  | { status: "disabled" }
  /** No session where the student was corrected on it (or that year is locked). */
  | { status: "not-corrected" };

export interface MyCommentView {
  id: string;
  body: string;
  isReply: boolean;
  upCount: number;
  replyCount: number;
  /** "pending" = hidden by the alerts; "removed" = hidden or deleted by the team. */
  status: "visible" | "pending" | "removed";
  pinned: boolean;
  /** ISO */
  createdAt: string;
  questionExcerpt: string;
  examLabel: string;
  href: string;
}

export interface MyCommentsData {
  comments: MyCommentView[];
  /** More than the shown ones exist. */
  more: boolean;
  /** Comments and replies counted (not deleted by their author). */
  total: number;
  /** ▲ received on public comments in this faculty. */
  ups: number;
}
