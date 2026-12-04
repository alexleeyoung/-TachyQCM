// Exams of the "Session par examen" catalog: labels, ordering, naming and time.
// Pure: shared by the server and the client.

import type { QuestionKind } from "@/lib/question-types";
import { estimateMinutes, kindLabel, SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";
import { SESSION_NAME_MAX, truncate } from "@/lib/sessions/naming";

export type ExamPeriod = "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "RATTRAPAGE" | "SYNTHESE";

export const PERIOD_ORDER: ExamPeriod[] = ["P1", "P2", "P3", "P4", "P5", "P6", "RATTRAPAGE", "SYNTHESE"];

export const PERIOD_LABELS: Record<ExamPeriod, string> = {
  P1: "P1",
  P2: "P2",
  P3: "P3",
  P4: "P4",
  P5: "P5",
  P6: "P6",
  RATTRAPAGE: "Rattrapage",
  SYNTHESE: "Synthèse",
};

/** Label of a period; unknown values are shown as they are. */
export function periodLabel(period: string): string {
  return PERIOD_LABELS[period as ExamPeriod] ?? period;
}

/** P1 … P6, then Rattrapage, then Synthèse. */
export function comparePeriods(a: ExamPeriod, b: ExamPeriod): number {
  return PERIOD_ORDER.indexOf(a) - PERIOD_ORDER.indexOf(b);
}

/** One exam of the year's catalog (same for every student). */
export interface CatalogExam {
  id: string;
  moduleId: string;
  /** Externat / Résidanat (the city is the faculty). */
  kind: SourceKind;
  examYear: number;
  period: ExamPeriod;
  /** ISO date its first questions were published; null when never set ("Nouveau" badge). */
  publishedAt: string | null;
  /** Published, non-deleted questions. */
  questionCount: number;
  /** QCM / QCS / QROC = standalone questions; CAS_CLINIQUE = questions of a clinical case. */
  typeCounts: Record<QuestionKind, number>;
  caseCount: number;
  courseIds: string[];
}

interface LabelledExam {
  kind: string;
  examYear: number;
  period: string;
}

/** "Cardiologie 2024 · P2 · Externat", or "2024 · P2 · Externat" without a module name. */
export function examLabel(exam: LabelledExam & { moduleName?: string }): string {
  const year = exam.moduleName ? `${exam.moduleName} ${exam.examYear}` : String(exam.examYear);
  return `${year} · ${periodLabel(exam.period)} · ${kindLabel(exam.kind)}`;
}

/** Externat before Résidanat. */
export function compareKinds(a: string, b: string): number {
  return SOURCE_KINDS.indexOf(a as SourceKind) - SOURCE_KINDS.indexOf(b as SourceKind);
}

export interface NamingExam extends LabelledExam {
  moduleId: string;
  moduleName: string;
}

function yearSpan(exams: NamingExam[]): string {
  const years = exams.map((e) => e.examYear);
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? `${min}` : `${min}–${max}`;
}

/** Name used when the student leaves the field empty. Exams in the chosen order. */
export function buildExamSessionName(exams: NamingExam[]): string {
  if (exams.length === 0) return "Nouvelle session";
  if (exams.length === 1) {
    const [e] = exams;
    return truncate(`${e.moduleName} · ${kindLabel(e.kind)} ${e.examYear} ${periodLabel(e.period)}`, SESSION_NAME_MAX);
  }

  const modules = [...new Map(exams.map((e) => [e.moduleId, e.moduleName])).values()];
  const count = `${exams.length} examens`;
  let name: string;
  if (modules.length === 1) name = `${modules[0]} · ${count} (${yearSpan(exams)})`;
  else if (modules.length === 2) name = `${modules[0]} + ${modules[1]} · ${count}`;
  else name = `${modules[0]} + ${modules.length - 1} modules · ${count}`;
  return truncate(name, SESSION_NAME_MAX);
}

/** "Erreurs · Cardiologie · Externat 2024 P2" */
export function buildMistakesSessionName(exam: NamingExam): string {
  return truncate(`Erreurs · ${buildExamSessionName([exam])}`, SESSION_NAME_MAX);
}

// ------------------------------------------------------------
// The student's progress per exam (Part 4)
// ------------------------------------------------------------

/** One exam the student has touched (answers, or a by-exam session of this exam alone). */
export interface ExamProgress {
  examId: string;
  /** Distinct questions of the exam answered at least once (any session, BY_QCM included). */
  answered: number;
  /** Distinct questions whose latest answer is correct. */
  correct: number;
  /** Distinct questions whose latest answer is wrong. */
  wrong: number;
  /** ISO date, null when nothing is answered. */
  lastAnsweredAt: string | null;
  /** Latest unfinished BY_EXAM session made of this exam alone. */
  openSessionId: string | null;
  /** Latest completed BY_EXAM session made of this exam alone. */
  lastCompletedSessionId: string | null;
}

/** Jamais fait / En cours / Fait. */
export type ExamStatus = "todo" | "started" | "done";
export const EXAM_STATUSES: ExamStatus[] = ["todo", "started", "done"];
export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  todo: "Jamais fait",
  started: "En cours",
  done: "Fait",
};

/**
 * From answered / questionCount: nothing answered = todo, every question answered
 * at least once = done, anything between = started (also when the answers come
 * from QCM sessions: "Reprendre" only shows when a by-exam session is open).
 */
export function examStatus(progress: Pick<ExamProgress, "answered"> | undefined, questionCount: number): ExamStatus {
  const answered = progress?.answered ?? 0;
  if (answered === 0) return "todo";
  return answered >= questionCount ? "done" : "started";
}

/** Score in % of the exam's questions whose latest answer is correct (capped at 100). */
export function examScore(progress: Pick<ExamProgress, "correct"> | undefined, questionCount: number): number {
  if (!progress || questionCount === 0) return 0;
  return Math.min(100, Math.round((progress.correct / questionCount) * 100));
}

/** What the catalog shows about one exam for this student. */
export interface ExamMine {
  status: ExamStatus;
  answered: number;
  /** Only for "done". */
  score: number | null;
  wrong: number;
  openSessionId: string | null;
  lastCompletedSessionId: string | null;
}

export function examMine(progress: ExamProgress | undefined, questionCount: number): ExamMine {
  const status = examStatus(progress, questionCount);
  return {
    status,
    answered: Math.min(progress?.answered ?? 0, questionCount),
    score: status === "done" ? examScore(progress, questionCount) : null,
    wrong: progress?.wrong ?? 0,
    openSessionId: progress?.openSessionId ?? null,
    lastCompletedSessionId: progress?.lastCompletedSessionId ?? null,
  };
}

/** A catalog exam as this student's page shows it. `mine` is null while the progress loads (or failed). */
export type ExamView = CatalogExam & { isNew: boolean; mine: ExamMine | null };

/** "Nouveau": published in the last 30 days. */
export const NEW_EXAM_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isNewExam(exam: Pick<CatalogExam, "publishedAt">, now: Date): boolean {
  if (!exam.publishedAt) return false;
  const published = new Date(exam.publishedAt).getTime();
  return Number.isFinite(published) && now.getTime() - published < NEW_EXAM_DAYS * DAY_MS;
}

// ------------------------------------------------------------
// Quick picks: one tap fills the tray (still editable)
// ------------------------------------------------------------

/** Newest first, then P1 … Synthèse, then kind. */
function compareNewest(a: CatalogExam, b: CatalogExam): number {
  return b.examYear - a.examYear || comparePeriods(a.period, b.period) || compareKinds(a.kind, b.kind);
}

const inModules = (moduleIds: string[]) => (e: CatalogExam) => moduleIds.length === 0 || moduleIds.includes(e.moduleId);

/** 📅 Every exam of the newest exam year of these modules (none = all), up to `max`. */
export function pickLatestYear(exams: CatalogExam[], moduleIds: string[], max: number): string[] {
  const pool = exams.filter(inModules(moduleIds));
  if (pool.length === 0) return [];
  const newest = Math.max(...pool.map((e) => e.examYear));
  return pool
    .filter((e) => e.examYear === newest)
    .sort(compareNewest)
    .slice(0, max)
    .map((e) => e.id);
}

/** 🆕 Up to `count` exams never done, newest first. */
export function pickNeverDone(
  exams: CatalogExam[],
  statusOf: (examId: string) => ExamStatus | undefined,
  moduleIds: string[],
  count = 3,
): string[] {
  return exams
    .filter((e) => inModules(moduleIds)(e) && statusOf(e.id) === "todo")
    .sort(compareNewest)
    .slice(0, count)
    .map((e) => e.id);
}

/** 🔁 Every exam of one period across years ("Toutes les P2"), newest first, up to `max`. */
export function pickSamePeriod(exams: CatalogExam[], period: ExamPeriod, moduleIds: string[], max: number): string[] {
  return exams
    .filter((e) => e.period === period && inModules(moduleIds)(e))
    .sort(compareNewest)
    .slice(0, max)
    .map((e) => e.id);
}

/** Estimated minutes for these exams (1.5 min per question, 3 per clinical-case question). */
export function estimateExamMinutes(exams: Pick<CatalogExam, "questionCount" | "typeCounts">[]): number {
  const total = exams.reduce((n, e) => n + e.questionCount, 0);
  if (total === 0) return 0;
  const inCases = exams.reduce((n, e) => n + e.typeCounts.CAS_CLINIQUE, 0);
  return estimateMinutes(total, inCases / total);
}
