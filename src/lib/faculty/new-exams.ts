// "Nouveau à Alger" banner (I3): exams published in the student's faculty since their
// last visit. Pure: the server reads the candidates, these rules decide what shows.

import { periodLabel } from "@/lib/sessions/exams";

/** The visit date is moved forward at most this often by page loads alone. */
export const VISIT_TOUCH_INTERVAL_MS = 60 * 60 * 1000;

/** Exams shown by name in the banner; the rest are only counted. */
export const NEW_EXAMS_LABELS = 2;

export interface NewExamCandidate {
  facultyYearId: string;
  yearSlug: string;
  moduleName: string;
  examYear: number;
  period: string;
  publishedAt: Date;
}

export interface NewExamsBanner {
  count: number;
  /** "Cardiologie 2025 · P1", newest first. */
  labels: string[];
  /** Level slug of the newest exam: the "Voir" link opens that year's catalog. */
  yearSlug: string;
}

/**
 * - first visit (no `lastSeenAt`): nothing, the visit only starts being remembered
 * - exams published after `lastSeenAt`, in years the student can open: counted, newest first
 * - nothing new: nothing
 */
export function newExamsBanner(
  candidates: NewExamCandidate[],
  accessibleYearIds: string[],
  lastSeenAt: Date | null,
): NewExamsBanner | null {
  if (!lastSeenAt) return null;
  const open = new Set(accessibleYearIds);
  const exams = candidates
    .filter((e) => open.has(e.facultyYearId) && e.publishedAt.getTime() > lastSeenAt.getTime())
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  if (exams.length === 0) return null;
  return {
    count: exams.length,
    labels: exams.slice(0, NEW_EXAMS_LABELS).map((e) => `${e.moduleName} ${e.examYear} · ${periodLabel(e.period)}`),
    yearSlug: exams[0].yearSlug,
  };
}

/** Whether this dashboard load should move the visit date to now (first visit, or an hour since). */
export function shouldTouchVisit(lastSeenAt: Date | null, now: Date): boolean {
  return !lastSeenAt || now.getTime() - lastSeenAt.getTime() >= VISIT_TOUCH_INTERVAL_MS;
}
