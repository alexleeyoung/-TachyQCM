import type { EditorQuestionType, QuestionFormValues } from "@/lib/admin/question-form";
import type { ReportTab } from "@/lib/admin/reports";
import type { CaseInfo } from "@/lib/sessions/map";
import type { StaffCommentsSummary } from "@/types/comments";
import type { OptionStats, ReportReasonCode } from "@/types/player";

/** G5: an option marked wrong that most students choose. */
export interface SuspectInfo {
  label: string;
  /** Percentage (0–100) of answers that chose it. */
  share: number;
  /** Answers the share is based on. */
  total: number;
}

/** R2: a sub admin asked an admin about this question's open reports. */
export interface Escalation {
  at: string;
  byName: string | null;
  note: string;
}

/** One question of the inbox, with its reports of the tab's status (or none: "Suspectes"). */
export interface ReportGroup {
  questionId: string;
  /** Number in exam order. */
  number: number;
  /** "Cardiologie 2024 · P2" */
  examAdminLabel: string;
  /** One line, formatting markers removed. */
  excerpt: string;
  type: EditorQuestionType;
  inCase: boolean;
  authorName: string | null;
  /** Reports of the tab's status, per reason. */
  reasons: Partial<Record<ReportReasonCode, number>>;
  count: number;
  /** ISO, null in "Suspectes". */
  newestAt: string | null;
  oldestAt: string | null;
  /** Closed tabs: the latest closing, and who did it. */
  handledAt: string | null;
  handledByName: string | null;
  suspect: SuspectInfo | null;
  /** Open tab only: escalated since the last decision on this question. */
  escalation: Escalation | null;
}

export type ReportTabCounts = Record<ReportTab, number>;

export interface ReportList {
  groups: ReportGroup[];
  /** Groups matching beyond the ones loaded. */
  total: number;
}

export interface ReportEntry {
  id: string;
  reason: ReportReasonCode;
  message: string | null;
  status: "OPEN" | "FIXED" | "REJECTED";
  createdAt: string;
  studentId: string;
  studentName: string;
  handledAt: string | null;
  handledByName: string | null;
}

/** A past "Corrigé" / "Rejeté" / "Correction vérifiée" / "Escaladé" on this question (from the audit rows). */
export interface ReportClosure {
  at: string;
  actorName: string | null;
  kind: "FIXED" | "REJECTED" | "CHECKED" | "ESCALATED";
  count: number;
  note: string | null;
}

/** The detail pane: the question as stored, its option statistics and every report. */
export interface ReportGroupDetail {
  questionId: string;
  status: "DRAFT" | "PUBLISHED";
  values: QuestionFormValues;
  number: number;
  total: number;
  courseName: string;
  examAdminLabel: string;
  examStudentLabel: string;
  authorName: string | null;
  clinicalCase: { id: string; statement: string; imageUrl: string | null; imageAlt: string | null; info: CaseInfo } | null;
  /** All students' answers (no minimum here, unlike the player). */
  optionStats: OptionStats | null;
  suspect: SuspectInfo | null;
  /** Comments part 5: the question's top comments. */
  comments: StaffCommentsSummary;
  reports: ReportEntry[];
  closures: ReportClosure[];
  /** Open reports escalated since the last decision (R2). */
  escalation: Escalation | null;
}

export interface CloseReportsResult {
  closed: number;
  /** Reporters who got (or were due) the "Merci" email. */
  thanked: number;
}
