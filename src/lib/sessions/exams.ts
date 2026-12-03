// Exams of the "Session par examen" catalog: labels, ordering, naming and time.
// Pure: shared by the server and the client.

import type { QuestionKind } from "@/lib/question-types";
import { estimateMinutes, type SourceKind } from "@/lib/sessions/filters";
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
  source: { id: string; name: string; kind: SourceKind };
  examYear: number;
  period: ExamPeriod;
  /** ISO date. */
  createdAt: string;
  /** Published, non-deleted questions. */
  questionCount: number;
  /** QCM / QCS / QROC = standalone questions; CAS_CLINIQUE = questions of a clinical case. */
  typeCounts: Record<QuestionKind, number>;
  caseCount: number;
  courseIds: string[];
}

interface LabelledExam {
  source: { name: string };
  examYear: number;
  period: string;
}

/** "Externat Alger 2024 · P2" */
export function examLabel(exam: LabelledExam): string {
  return `${exam.source.name} ${exam.examYear} · ${periodLabel(exam.period)}`;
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
    return truncate(`${e.moduleName} · ${e.source.name} ${e.examYear} ${periodLabel(e.period)}`, SESSION_NAME_MAX);
  }

  const modules = [...new Map(exams.map((e) => [e.moduleId, e.moduleName])).values()];
  const count = `${exams.length} examens`;
  let name: string;
  if (modules.length === 1) name = `${modules[0]} · ${count} (${yearSpan(exams)})`;
  else if (modules.length === 2) name = `${modules[0]} + ${modules[1]} · ${count}`;
  else name = `${modules[0]} + ${modules.length - 1} modules · ${count}`;
  return truncate(name, SESSION_NAME_MAX);
}

/** Estimated minutes for these exams (1.5 min per question, 3 per clinical-case question). */
export function estimateExamMinutes(exams: Pick<CatalogExam, "questionCount" | "typeCounts">[]): number {
  const total = exams.reduce((n, e) => n + e.questionCount, 0);
  if (total === 0) return 0;
  const inCases = exams.reduce((n, e) => n + e.typeCounts.CAS_CLINIQUE, 0);
  return estimateMinutes(total, inCases / total);
}
