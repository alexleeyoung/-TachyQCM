import type { TypeCounts } from "@/lib/question-types";

export type HistoryStatus = "todo" | "started" | "done" | "locked";
export type HistoryTiming = "PRACTICE" | "EXAM";
export type HistoryMix = "single" | "mixed";
export type HistorySort = "recent" | "oldest" | "score" | "progress" | "name";

/** What the list is asked to show (from the URL, unknown values dropped). */
export interface HistoryState {
  query: string;
  moduleIds: string[];
  /** true = the session must contain every chosen module (else at least one). */
  matchAll: boolean;
  mix: HistoryMix | null;
  /** Exact module sets ("idA+idB", ids sorted). */
  combos: string[];
  statuses: HistoryStatus[];
  sort: HistorySort;
  page: number;
}

export interface HistoryModuleRef {
  id: string;
  name: string;
  sort: number;
}

/** One QCM session of the student, light enough to filter every session of the year in memory. */
export interface HistoryRow {
  id: string;
  name: string;
  timing: HistoryTiming;
  timeLimitMinutes: number | null;
  shuffle: boolean;
  examYearFrom: number | null;
  examYearTo: number | null;
  typeFilters: string[];
  kindFilters: string[];
  /** Modules of the chosen courses, program order. */
  modules: HistoryModuleRef[];
  questionsCount: number;
  answered: number;
  correct: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  locked: boolean;
  /** 1 for a first session, 2 for its "Nouvelle tentative"… (chain of retry_of_id, depth ≤ 20). */
  attempt: number;
  /** Matches the search (computed in SQL, accent-insensitive). */
  matches: boolean;
}

/** A card of the list. */
export interface HistorySession extends HistoryRow {
  status: HistoryStatus;
  /** Rounded % of correct answers among the answered ones; null when it can't be shown yet. */
  score: number | null;
  typeCounts: TypeCounts;
}

export interface HistoryCombo {
  key: string;
  label: string;
  count: number;
}

export interface HistoryFacets {
  byModule: Record<string, number>;
  byMix: Record<HistoryMix, number>;
  byStatus: Record<HistoryStatus, number>;
  combos: HistoryCombo[];
}

export interface HistoryPage {
  sessions: HistorySession[];
  /** Sessions matching the filters. */
  total: number;
  /** Every QCM session of the year (and the locked ones), whatever the filters. */
  totalAll: number;
  page: number;
  pageCount: number;
  modules: HistoryModuleRef[];
  facets: HistoryFacets;
}

/** What each card button may do (part 2). */
export interface CardActions {
  resume: { kind: "renew" | "start" | "resume" | "review"; label: string };
  restart: { enabled: true } | { enabled: false; reason: string };
}

/** One question of a session to restart, in the old session's order. */
export interface RestartRow {
  questionId: string;
  clinicalCaseId: string | null;
  /** Still published and not deleted. */
  live: boolean;
}
