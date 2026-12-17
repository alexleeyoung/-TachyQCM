import type { TypeCounts } from "@/lib/question-types";

/** Which list: sessions par questions (`/sessions/qcm`) or par examen (`/sessions/exam`). */
export type HistoryMode = "qcm" | "exam";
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

/** One exam of an exam session, with the catalog's label ("Cardiologie 2024 · P2 · Externat"). */
export interface HistoryExamRef {
  id: string;
  label: string;
}

/** One session of the student, light enough to filter every session of the year in memory. */
export interface HistoryRow {
  id: string;
  mode: HistoryMode;
  name: string;
  timing: HistoryTiming;
  timeLimitMinutes: number | null;
  shuffle: boolean;
  examYearFrom: number | null;
  examYearTo: number | null;
  typeFilters: string[];
  kindFilters: string[];
  /** Modules of the chosen courses (exam sessions: of the chosen exams), program order. */
  modules: HistoryModuleRef[];
  /** Exam sessions: the exams in the student's chosen order; empty for QCM sessions. */
  exams: HistoryExamRef[];
  questionsCount: number;
  answered: number;
  correct: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  locked: boolean;
  facultyYearId: string;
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
  /** Locked, and the year's only periods were free trials: "Activer" instead of "Renouveler". */
  fromTrial?: boolean;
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
  /** Part of the chosen subset ("Refaire ces n questions"); a picked case question brings its whole case. */
  picked?: boolean;
}

/** Which questions a new attempt keeps: all of them, the wrong ones or the flagged ones (part 3). */
export type RestartVariant = "all" | "wrong" | "flagged";

// ------------------------------------------------------------
// Statistics of one session (part 3)
// ------------------------------------------------------------

export type Confidence = "SURE" | "UNSURE" | "GUESS";
export type StatsKind = "QCM" | "QCS" | "QROC" | "CAS_CLINIQUE";

/** One group of the grouped stats query: session questions sharing every key below. */
export interface StatsGroup {
  moduleId: string;
  moduleName: string;
  moduleSort: number;
  courseId: string;
  courseName: string;
  kind: StatsKind;
  examId: string;
  examYear: number;
  confidence: Confidence | null;
  total: number;
  answered: number;
  /** Graded correct / wrong (a QROC waiting for its self-assessment is neither). */
  correct: number;
  wrong: number;
  timeSec: number;
  timedCount: number;
  flagged: number;
}

export interface BreakdownItem {
  key: string;
  label: string;
  total: number;
  answered: number;
  correct: number;
  wrong: number;
  /** Rounded % correct among the graded ones; null without a graded answer or while the score is hidden. */
  score: number | null;
}

export interface SessionBreakdowns {
  /** Exam sessions with 2 exams or more, in the session's exam order (not weakest first). */
  exams: BreakdownItem[];
  /** Only when the session covers 2 modules or more. */
  modules: BreakdownItem[];
  courses: BreakdownItem[];
  types: BreakdownItem[];
  /** Only when a QCM session spans 2 exam years or more (exam sessions: never, the exam bars show the year). */
  years: BreakdownItem[];
}

export interface ConfidenceShare {
  confidence: Confidence;
  label: string;
  graded: number;
  correct: number;
  /** Rounded % correct; null without a graded answer. */
  share: number | null;
}

export interface ConfidenceSummary {
  shares: ConfidenceShare[];
  /** "Sûr mais faux": the dangerous ones. */
  sureButWrong: number;
}

export interface StatsTotals {
  total: number;
  answered: number;
  correct: number;
  wrong: number;
  flagged: number;
  timeSec: number;
  timedCount: number;
}

export type ReviewResult = "correct" | "wrong" | "pending" | "unanswered" | "hidden";
export type ReviewTab = "wrong" | "flagged" | "unanswered" | "all";

/** One question of the "Questions à revoir" list; correct labels only once it may be corrected. */
export interface ReviewRow {
  position: number;
  /** "Q14", or "Examen 2 · Q 14" in a session of several exams. */
  number: string;
  examId: string;
  kind: StatsKind;
  courseName: string;
  examLabel: string;
  excerpt: string;
  flagged: boolean;
  /** Student's ticked labels (their own answer, never secret). */
  selected: string[];
  /** null until the question may be corrected (practice answered, or session completed). */
  correctLabels: string[] | null;
  result: ReviewResult;
}

export interface AttemptRow {
  id: string;
  name: string;
  createdAt: string;
  questionsCount: number;
  answered: number;
  score: number | null;
  current: boolean;
}

export interface AttemptProgress {
  /** Questions both attempts graded. */
  shared: number;
  before: number;
  after: number;
  /** after − before, in points. */
  delta: number;
}

export interface SessionStats {
  session: HistorySession;
  /** false for an exam-mode session that isn't finished: progress and time only. */
  scoreVisible: boolean;
  totals: StatsTotals;
  breakdowns: SessionBreakdowns;
  /** null when the student never used the confidence picker, or while the score is hidden. */
  confidence: ConfidenceSummary | null;
  review: ReviewRow[];
  attempts: AttemptRow[];
  /** Against the attempt this one restarted; null without one or without a shared graded question. */
  progress: AttemptProgress | null;
  yearSlug: string;
}
