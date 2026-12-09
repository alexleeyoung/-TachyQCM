// Team follow-up (sub admin workspace part 5): assignments, requests and the team page.
// Pure: the services in src/server/admin/team.ts load the rows.

import { adminFacultyPath, editorFacultyPath } from "@/lib/faculty/paths";
import { examLabel } from "@/lib/sessions/exams";
import { algiersDay } from "@/lib/streak";
import type { ContentRequestRow, ContentRequestStatus, ExamAssignee } from "@/types/admin-team";

// ------------------------------------------------------------
// Assignments (T1)
// ------------------------------------------------------------

export const ASSIGNMENT_STATES = ["none", "open", "done"] as const;
export type AssignmentState = (typeof ASSIGNMENT_STATES)[number];

export const ASSIGNMENT_LABELS: Record<AssignmentState, string> = {
  none: "Non attribué",
  open: "En cours de saisie",
  done: "Terminé",
};

export function assignmentState(assignee: ExamAssignee | null | undefined): AssignmentState {
  if (!assignee) return "none";
  return assignee.doneAt ? "done" : "open";
}

/**
 * T2: typing in an exam assigned to someone else is allowed, with this warning
 * (null when nobody else holds it, or when they already finished it).
 */
export function assignedToOther(assignee: ExamAssignee | null | undefined, viewerId: string): ExamAssignee | null {
  if (!assignee || assignee.id === viewerId || assignee.doneAt) return null;
  return assignee;
}

/** Most assigned at once from the dialog (a whole module rarely has more). */
export const MAX_ASSIGN = 200;

// ------------------------------------------------------------
// Requests (T3)
// ------------------------------------------------------------

export const REQUEST_STATUS_LABELS: Record<ContentRequestStatus, string> = {
  OPEN: "En attente",
  DONE: "Traitée",
  REJECTED: "Refusée",
};

/** Note of a request or of a refusal. */
export const REQUEST_NOTE_MAX = 500;

/** "Cardiologie 2024 · P2 · Externat" or "cours « Bronchiolite » (Pédiatrie)". */
export function requestLabel(r: Pick<ContentRequestRow, "kind" | "moduleName" | "examKind" | "examYear" | "period" | "courseName">): string {
  if (r.kind === "EXAM" && r.examYear !== null && r.period && r.examKind) {
    return examLabel({ moduleName: r.moduleName, examYear: r.examYear, period: r.period, kind: r.examKind });
  }
  return `cours « ${r.courseName ?? "?"} » (${r.moduleName})`;
}

/** Handled requests shown on the team page and the requester's home. */
export const HANDLED_REQUESTS_SHOWN = 20;
/** The requester sees a handled request on their home for this many days. */
export const REQUEST_NEWS_DAYS = 30;

// ------------------------------------------------------------
// Team page (T4)
// ------------------------------------------------------------

export const TEAM_TABS = ["team", "requests"] as const;
export type TeamTab = (typeof TEAM_TABS)[number];

export function teamTabFrom(raw: string | undefined): TeamTab {
  return (TEAM_TABS as readonly string[]).includes(raw ?? "") ? (raw as TeamTab) : "team";
}

export const TEAM_WEEKS = 8;

/** "YYYY-MM-DD" moved by `delta` days (same as `shiftDay` in stats.ts, which imports exams.ts → this file). */
function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** Monday of the Algiers week of `day` ("2026-12-09", a Wednesday → "2026-12-07"). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return shiftDay(day, -((weekday + 6) % 7));
}

/** The Mondays of the last `count` Algiers weeks, oldest first (the current week last). */
export function lastWeeks(now: Date, count = TEAM_WEEKS): string[] {
  const current = weekStart(algiersDay(now));
  return Array.from({ length: count }, (_, i) => shiftDay(current, 7 * (i - (count - 1))));
}

/** First day of the Algiers month of `now` ("2026-12-01"). */
export function monthStartDay(now: Date): string {
  return `${algiersDay(now).slice(0, 7)}-01`;
}

/** One count per week, in the weeks' order; a week without a row is 0. */
export function fillWeeks(weeks: readonly string[], rows: readonly { week: string; n: number }[]): number[] {
  const byWeek = new Map(rows.map((r) => [r.week, r.n]));
  return weeks.map((w) => byWeek.get(w) ?? 0);
}

/** "Taux accepté": published without ever being sent back, among reviewed questions (null: nothing reviewed yet). */
export function acceptedRate(accepted: number, reviewed: number): number | null {
  if (reviewed <= 0) return null;
  return Math.round((Math.min(accepted, reviewed) / reviewed) * 100);
}

/** The admin question bank filtered on one author. */
export function authorBankPath(slug: string, userId: string): string {
  return adminFacultyPath(slug, `/questions?author=${encodeURIComponent(userId)}`);
}

export function teamPath(slug: string, tab: TeamTab = "team"): string {
  return adminFacultyPath(slug, tab === "team" ? "/team" : `/team?tab=${tab}`);
}

/** Where a handled request leads its author: the new exam, else the exam list. */
export function requestResultPath(slug: string, r: Pick<ContentRequestRow, "kind" | "status" | "resultId">): string | null {
  if (r.status !== "DONE") return null;
  return r.kind === "EXAM" && r.resultId ? editorFacultyPath(slug, `/exams/${r.resultId}`) : null;
}
