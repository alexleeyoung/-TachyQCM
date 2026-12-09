import type { ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";

/** Who types an exam (T1). `doneAt` set: the sub admin marked it "Terminé". */
export interface ExamAssignee {
  id: string;
  /** "Amine B." */
  name: string;
  /** ISO date the exam was assigned. */
  assignedAt: string;
  /** ISO date, null while still being typed. */
  doneAt: string | null;
}

/** A sub admin of the faculty, as the assignment dialogs list them. */
export interface TeamMemberRef {
  id: string;
  name: string;
  email: string;
}

/** One row of the team page (T4). */
export interface TeamMemberStats extends TeamMemberRef {
  /** Assigned exams not marked done. */
  assignedOpen: number;
  /** Live questions they created in the faculty this Algiers week (from Monday) and this month. */
  thisWeek: number;
  thisMonth: number;
  /** Drafts not sent back (being typed or waiting for review). */
  drafts: number;
  sentBack: number;
  published: number;
  /** Reviewed questions (published or sent back at least once) and those published without ever being sent back. */
  reviewed: number;
  accepted: number;
  openReports: number;
  /** ISO date of their latest audit row in this faculty, null when none. */
  lastActivity: string | null;
  /** Questions created per week, the 8 weeks of `TeamPage.weeks`, oldest first. */
  weekly: number[];
}

export interface TeamPage {
  members: TeamMemberStats[];
  /** Monday of each of the last 8 Algiers weeks ("2026-12-07"), oldest first. */
  weeks: string[];
}

export type ContentRequestKind = "EXAM" | "COURSE";
export type ContentRequestStatus = "OPEN" | "DONE" | "REJECTED";

/** A request for a missing exam or course (T3). */
export interface ContentRequestRow {
  id: string;
  kind: ContentRequestKind;
  moduleId: string;
  moduleName: string;
  /** "3ème année" */
  studyYearName: string;
  facultyYearId: string;
  examKind: SourceKind | null;
  examYear: number | null;
  period: ExamPeriod | null;
  courseName: string | null;
  note: string | null;
  status: ContentRequestStatus;
  requestedBy: TeamMemberRef | null;
  handledByName: string | null;
  responseNote: string | null;
  /** The exam or course created for it. */
  resultId: string | null;
  /** ISO dates. */
  createdAt: string;
  handledAt: string | null;
}

export interface RequestLists {
  open: ContentRequestRow[];
  /** The latest handled ones (done or rejected), newest first. */
  handled: ContentRequestRow[];
}
