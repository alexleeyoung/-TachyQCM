// Admin exam list (search, filters, sort, page), coverage grid and labels.
// Pure: the service loads every exam row once, these functions do the rest.

import { pageWindow, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { ASSIGNMENT_LABELS, ASSIGNMENT_STATES, assignmentState } from "@/lib/admin/team";
import { normalizeSearch, searchTerms } from "@/lib/sessions/exam-filters";
import { compareKinds, comparePeriods, PERIOD_ORDER, periodLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { kindLabel, SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { plainText } from "@/lib/text/format";
import type { AdminExamPage, AdminExamRow, CoverageGrid, FacetOption } from "@/types/admin-exams";

export const MIN_EXAM_YEAR = 1990;

/** Exam years the form accepts: 1990 … next year. */
export function examYearBounds(now: Date): { min: number; max: number } {
  return { min: MIN_EXAM_YEAR, max: now.getFullYear() + 1 };
}

/** "Cardiologie 2024 · P2" */
export function examAdminLabel(exam: { moduleName: string; examYear: number; period: string }): string {
  return `${exam.moduleName} ${exam.examYear} · ${periodLabel(exam.period)}`;
}

// ------------------------------------------------------------
// Content state
// ------------------------------------------------------------

export const EXAM_CONTENTS = ["empty", "drafts", "complete"] as const;
export type ExamContent = (typeof EXAM_CONTENTS)[number];

export const EXAM_CONTENT_LABELS: Record<ExamContent, string> = {
  empty: "Vide",
  drafts: "Avec brouillons",
  complete: "Complet",
};

/** Vide: no question; Avec brouillons: at least one draft; Complet: published questions only. */
export function examContent(exam: Pick<AdminExamRow, "published" | "drafts">): ExamContent {
  if (exam.drafts > 0) return "drafts";
  return exam.published > 0 ? "complete" : "empty";
}

// ------------------------------------------------------------
// Table state
// ------------------------------------------------------------

export const EXAM_SORTS = ["recent", "module", "year", "fewest"] as const;
export type ExamSort = (typeof EXAM_SORTS)[number];
export const EXAM_FILTERS = ["studyYear", "module", "kind", "examYear", "period", "content", "assignment"] as const;
export type ExamFilter = (typeof EXAM_FILTERS)[number];

export const EXAM_SORT_LABELS: Record<ExamSort, string> = {
  recent: "Plus récents",
  module: "Module",
  year: "Année d'examen",
  fewest: "Le moins de questions",
};

export const EXAM_TABLE: TableConfig<ExamSort, ExamFilter> = {
  sorts: EXAM_SORTS,
  defaultSort: "recent",
  filters: {
    studyYear: null,
    module: null,
    kind: SOURCE_KINDS,
    examYear: null,
    period: PERIOD_ORDER,
    content: EXAM_CONTENTS,
    assignment: ASSIGNMENT_STATES,
  },
};

export type ExamTableState = TableState<ExamSort, ExamFilter>;

export const EXAM_VIEWS = ["table", "coverage"] as const;
export type ExamsView = (typeof EXAM_VIEWS)[number];

export function examsViewFromParams(params: Params): ExamsView {
  return oneOf(EXAM_VIEWS, [first(params.view) ?? ""])[0] ?? "table";
}

function searchText(row: AdminExamRow): string {
  return normalizeSearch(
    [row.moduleName, kindLabel(row.kind), row.examYear, row.studyYearName, row.studyYearSlug, periodLabel(row.period)].join(" "),
  );
}

function filterValue(row: AdminExamRow, key: ExamFilter): string {
  switch (key) {
    case "studyYear":
      return row.facultyYearId;
    case "module":
      return row.moduleId;
    case "kind":
      return row.kind;
    case "examYear":
      return String(row.examYear);
    case "period":
      return row.period;
    case "content":
      return examContent(row);
    case "assignment":
      return assignmentState(row.assignee);
  }
}

/** Search words all present, and every filter matched (none = all, OR inside, AND between), `except` ignored. */
function matches(row: AdminExamRow, text: string, terms: string[], state: ExamTableState, except?: ExamFilter): boolean {
  if (!terms.every((t) => text.includes(t))) return false;
  return EXAM_FILTERS.every((key) => key === except || state.filters[key].length === 0 || state.filters[key].includes(filterValue(row, key)));
}

function compareRecent(a: AdminExamRow, b: AdminExamRow): number {
  return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
}

function compareExamYear(a: AdminExamRow, b: AdminExamRow): number {
  return b.examYear - a.examYear || comparePeriods(a.period, b.period) || compareKinds(a.kind, b.kind);
}

const SORTERS: Record<ExamSort, (a: AdminExamRow, b: AdminExamRow) => number> = {
  recent: compareRecent,
  module: (a, b) =>
    a.studyYearOrder - b.studyYearOrder || a.moduleName.localeCompare(b.moduleName, "fr") || compareExamYear(a, b),
  year: (a, b) => compareExamYear(a, b) || a.moduleName.localeCompare(b.moduleName, "fr"),
  fewest: (a, b) => a.published + a.drafts - (b.published + b.drafts) || compareRecent(a, b),
};

export function sortExamRows(rows: AdminExamRow[], sort: ExamSort): AdminExamRow[] {
  return [...rows].sort(SORTERS[sort]);
}

/** Options of one filter with their counts, from the rows matching every other filter and the search. */
function facet(
  pool: AdminExamRow[],
  key: ExamFilter,
  label: (row: AdminExamRow) => string,
  order: (a: FacetOption & { row: AdminExamRow }, b: FacetOption & { row: AdminExamRow }) => number,
  all: AdminExamRow[],
): FacetOption[] {
  const options = new Map<string, FacetOption & { row: AdminExamRow }>();
  // Every value that exists, so a selected value never disappears from its popover
  for (const row of all) {
    const value = filterValue(row, key);
    if (!options.has(value)) options.set(value, { value, label: label(row), count: 0, row });
  }
  for (const row of pool) options.get(filterValue(row, key))!.count++;
  return [...options.values()].sort(order).map(({ value, label: l, count }) => ({ value, label: l, count }));
}

/** Search, filter, sort and paginate the exam rows; the filter options are counted like the student catalog's chips. */
export function queryExams(all: AdminExamRow[], state: ExamTableState): AdminExamPage {
  const terms = searchTerms(state.q);
  const indexed = all.map((row) => ({ row, text: searchText(row) }));
  const poolFor = (except?: ExamFilter) => indexed.filter((r) => matches(r.row, r.text, terms, state, except)).map((r) => r.row);

  const visible = sortExamRows(poolFor(), state.sort);
  const window = pageWindow(visible.length, state.page, state.size);

  const byLabel = (a: FacetOption, b: FacetOption) => a.label.localeCompare(b.label, "fr");
  const contentOrder = (a: FacetOption, b: FacetOption) =>
    EXAM_CONTENTS.indexOf(a.value as ExamContent) - EXAM_CONTENTS.indexOf(b.value as ExamContent);

  // Modules: only those of the chosen study years (all when none)
  const moduleScope = state.filters.studyYear.length === 0 ? all : all.filter((r) => state.filters.studyYear.includes(r.facultyYearId));

  return {
    rows: visible.slice(window.skip, window.skip + window.take),
    total: visible.length,
    window,
    totalAll: all.length,
    publishedAll: all.reduce((sum, r) => sum + r.published, 0),
    options: {
      studyYear: facet(poolFor("studyYear"), "studyYear", (r) => r.studyYearName, (a, b) => a.row.studyYearOrder - b.row.studyYearOrder, all),
      module: facet(
        poolFor("module").filter((r) => moduleScope.includes(r)),
        "module",
        (r) => `${r.moduleName} · ${r.studyYearName}`,
        (a, b) => a.row.studyYearOrder - b.row.studyYearOrder || byLabel(a, b),
        moduleScope,
      ),
      kind: facet(poolFor("kind"), "kind", (r) => kindLabel(r.kind), (a, b) => compareKinds(a.value as SourceKind, b.value as SourceKind), all),
      examYear: facet(poolFor("examYear"), "examYear", (r) => String(r.examYear), (a, b) => Number(b.value) - Number(a.value), all),
      period: facet(poolFor("period"), "period", (r) => periodLabel(r.period), (a, b) => comparePeriods(a.value as ExamPeriod, b.value as ExamPeriod), all),
      content: EXAM_CONTENTS.map((value) => ({
        value,
        label: EXAM_CONTENT_LABELS[value],
        count: poolFor("content").filter((r) => examContent(r) === value).length,
      })).sort(contentOrder),
      assignment: ASSIGNMENT_STATES.map((value) => ({
        value,
        label: ASSIGNMENT_LABELS[value],
        count: poolFor("assignment").filter((r) => assignmentState(r.assignee) === value).length,
      })),
    },
  };
}

// ------------------------------------------------------------
// Coverage grid: one module and one exam kind, years × periods
// ------------------------------------------------------------

const BASE_PERIODS: ExamPeriod[] = ["P1", "P2", "P3", "RATTRAPAGE", "SYNTHESE"];
/** At least this many years shown, so the gaps of recent years are visible. */
const MIN_YEARS_SHOWN = 5;

type CoverageExam = Pick<AdminExamRow, "id" | "kind" | "examYear" | "period" | "published" | "drafts" | "assignee">;

/** The kind with the most exams in the module (ties: Externat first). */
export function pickCoverageKind(exams: Pick<AdminExamRow, "kind">[]): SourceKind {
  const counts = new Map<SourceKind, number>();
  for (const e of exams) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  let best: SourceKind = SOURCE_KINDS[0];
  for (const kind of SOURCE_KINDS) if ((counts.get(kind) ?? 0) > (counts.get(best) ?? 0)) best = kind;
  return best;
}

/**
 * Rows: newest year (this year or later exams) down to the oldest exam, at least
 * 5 years. Columns: P1–P3, Rattrapage, Synthèse, plus P4–P6 when the module uses them
 * (any kind, so switching kind keeps the same columns).
 */
export function buildCoverage(moduleExams: CoverageExam[], kind: SourceKind, now: Date): CoverageGrid {
  const used = new Set(moduleExams.map((e) => e.period));
  const periods = PERIOD_ORDER.filter((p) => BASE_PERIODS.includes(p) || used.has(p));
  const own = moduleExams.filter((e) => e.kind === kind);

  const years = own.map((e) => e.examYear);
  const top = Math.max(now.getFullYear(), ...years);
  const bottom = Math.max(MIN_EXAM_YEAR, Math.min(top - (MIN_YEARS_SHOWN - 1), ...years));

  const byCell = new Map(own.map((e) => [`${e.examYear}:${e.period}`, e]));
  const rows = [];
  for (let year = top; year >= bottom; year--) {
    rows.push({
      year,
      cells: periods.map((period) => {
        const exam = byCell.get(`${year}:${period}`);
        return {
          period,
          exam: exam ? { id: exam.id, published: exam.published, drafts: exam.drafts, assignee: exam.assignee ?? null } : null,
        };
      }),
    });
  }
  return { periods, rows };
}

// ------------------------------------------------------------
// Exam page
// ------------------------------------------------------------

export type ContentSlot<Q, C> = { kind: "question"; question: Q } | { kind: "case"; case: C; number: number; questions: Q[] };

/**
 * Questions and clinical cases in exam order, as the student gets them: a case
 * takes its own position among the standalone questions (standalone first on a
 * tie, like `listExamQuestionIds`), its questions in their order inside it.
 * Cases are numbered 1, 2, … in that order; a case without questions still shows.
 */
export function orderExamContent<Q extends { id: string; position: number; caseId: string | null }, C extends { id: string; position: number }>(
  questions: Q[],
  cases: C[],
): ContentSlot<Q, C>[] {
  const inCase = new Map<string, Q[]>();
  for (const q of questions) if (q.caseId) inCase.set(q.caseId, [...(inCase.get(q.caseId) ?? []), q]);
  const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) => a.position - b.position || a.id.localeCompare(b.id);

  const slots = [
    ...questions.filter((q) => !q.caseId).map((q) => ({ position: q.position, rank: 0, id: q.id, question: q })),
    ...cases.map((c) => ({ position: c.position, rank: 1, id: c.id, case: c })),
  ].sort((a, b) => a.position - b.position || a.rank - b.rank || a.id.localeCompare(b.id));

  let caseNumber = 0;
  return slots.map((slot): ContentSlot<Q, C> => {
    if ("question" in slot) return { kind: "question", question: slot.question };
    caseNumber++;
    return { kind: "case", case: slot.case, number: caseNumber, questions: (inCase.get(slot.case.id) ?? []).sort(byPosition) };
  });
}

/** First characters of a statement, on one line. */
export function excerpt(text: string, max = 120): string {
  const flat = plainText(text).replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** Student catalog of the exam's faculty with this exam already in the tray. */
export function studentCatalogHref(exam: Pick<AdminExamRow, "id" | "studyYearSlug">, facultySlug: string): string {
  return `/${facultySlug}/sessions/new/exam?year=${encodeURIComponent(exam.studyYearSlug)}&exams=${encodeURIComponent(exam.id)}`;
}
