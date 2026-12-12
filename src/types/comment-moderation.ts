// Comments inbox (comments part 2): what the moderator's browser receives.

import type { EditorQuestionType, QuestionFormValues } from "@/lib/admin/question-form";
import type { CommentReportReason, CommentStatus } from "@/lib/comments/moderation";
import type { CaseInfo } from "@/lib/sessions/map";

/** One comment of the inbox list. */
export interface QueueItem {
  id: string;
  /** Two lines at most, cut on the server. */
  excerpt: string;
  authorName: string;
  status: CommentStatus;
  /** Open alerts. */
  reportCount: number;
  /** Open alerts per reason. */
  reasons: Partial<Record<CommentReportReason, number>>;
  upCount: number;
  /** A reply under another comment (comments part 3). */
  isReply: boolean;
  createdAt: string;
  /** ISO: the oldest open alert. */
  oldestReportAt: string | null;
  /** ISO: the latest decision (alerts handled, hidden or deleted by a moderator). */
  handledAt: string | null;
  questionId: string;
  /** "Cardiologie 2024 · P2 · Q4" */
  questionLabel: string;
  questionType: EditorQuestionType;
  inCase: boolean;
}

export interface QueueList {
  items: QueueItem[];
  /** Comments matching beyond the ones loaded. */
  total: number;
}

export interface QueueCounts {
  reported: number;
  hidden: number;
}

export interface CommentAlert {
  id: string;
  reason: CommentReportReason;
  message: string | null;
  status: "OPEN" | "ACCEPTED" | "REJECTED";
  createdAt: string;
  studentId: string;
  studentName: string;
  /** Staff alerts hide the comment at once. */
  staff: boolean;
  handledAt: string | null;
  handledByName: string | null;
}

/** Another comment of the same question, for context. */
export interface SiblingComment {
  id: string;
  body: string;
  authorName: string;
  status: CommentStatus;
  upCount: number;
  createdAt: string;
}

export interface CommentDetail {
  id: string;
  body: string;
  status: CommentStatus;
  upCount: number;
  createdAt: string;
  editedAt: string | null;
  hiddenAt: string | null;
  hiddenReason: string | null;
  hiddenByName: string | null;
  author: {
    id: string;
    name: string;
    /** Staff can't be banned. */
    staff: boolean;
    /** ISO, only while banned. */
    bannedUntil: string | null;
  };
  alerts: CommentAlert[];
  question: {
    id: string;
    status: "DRAFT" | "PUBLISHED";
    values: QuestionFormValues;
    number: number;
    total: number;
    courseName: string;
    examAdminLabel: string;
    examStudentLabel: string;
    clinicalCase: { id: string; statement: string; imageUrl: string | null; imageAlt: string | null; info: CaseInfo } | null;
  };
  siblings: SiblingComment[];
  siblingsTotal: number;
}

export interface DecisionResult {
  commentId: string;
  /** Alerts closed by the decision. */
  alerts: number;
}
