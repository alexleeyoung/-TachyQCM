// Admin dashboard numbers (admin part 14). Plain data: it goes through "use cache".

export type StatRange = "30d" | "12m";

/** One key number and the same number for the previous period. */
export interface Kpi {
  current: number;
  previous: number;
}

export interface BusinessKpis {
  /** Distinct users with a running period now; previous = at the start of the period. */
  activeSubscribers: Kpi;
  /** Users whose first subscription (ever, or in this faculty) falls in the period. */
  newSubscribers: Kpi;
  /** Approved receipts in the period, in DA. */
  revenue: Kpi;
  /** Users who answered at least one question in the last 7 days (always 7 days). */
  activeStudents: Kpi;
}

export interface SeriesPoint {
  /** "2026-12-09" for a day, "2026-12" for a month. */
  key: string;
  value: number;
}

/** One horizontal bar: a faculty (its color) or a level of a faculty. */
export interface BarItem {
  key: string;
  label: string;
  value: number;
  /** Faculty palette key ("red", …), for faculty bars only. */
  facultyColor: string | null;
  hidden: boolean;
}

/** Periods ending in the next 30 days without a later period on the same faculty year. */
export interface ExpirationRow {
  facultyYearId: string;
  facultyId: string;
  studyYearId: string;
  label: string;
  facultyColor: string;
  count: number;
}

export interface BusinessStats {
  range: StatRange;
  kpis: BusinessKpis;
  /** Global page: active subscribers per faculty; faculty home: per level. */
  bars: BarItem[];
  /** Last 12 Algiers months, oldest first. */
  revenueByMonth: SeriesPoint[];
  /** Last 30 Algiers days, oldest first. */
  answersByDay: SeriesPoint[];
  expirations: ExpirationRow[];
}

/** One row of the per-faculty table on `/admin`. */
export interface FacultyBreakdownRow {
  id: string;
  slug: string;
  name: string;
  color: string;
  isActive: boolean;
  openLevels: number;
  activeSubscribers: number;
  revenue: number;
  answers: number;
  /** People waiting on "Me prévenir", shown when the faculty has no open level ("Bientôt"). */
  interested: number | null;
  /** Latest end of a running launch price (ISO), null without one. */
  launchPriceEndsAt: string | null;
}

/** Content health of one level of a faculty. */
export interface ContentHealthRow {
  facultyYearId: string;
  label: string;
  hidden: boolean;
  published: number;
  drafts: number;
  /** Published questions without an explanation. */
  withoutExplanation: number;
  /** Exams without any (live) question. */
  emptyExams: number;
  openReports: number;
  /** Exams typed vs the years × periods grid of every module (N9). */
  coverage: { filled: number; total: number };
}
