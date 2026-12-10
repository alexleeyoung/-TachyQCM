// Search, filters and sort of the "Session par examen" catalog. Pure and
// unit-tested: everything runs on the client over the year's catalog, so
// filtering never calls the server.
//
// Rule shared with the QCM builder: nothing chosen = no restriction,
// several values = OR inside a filter, filters combine with AND.

import {
  EXAM_STATUSES,
  PERIOD_LABELS,
  PERIOD_ORDER,
  compareKinds,
  comparePeriods,
  type CatalogExam,
  type ExamMine,
  type ExamPeriod,
  type ExamStatus,
} from "@/lib/sessions/exams";
import { SOURCE_KINDS, SOURCE_KIND_LABELS, type SourceKind } from "@/lib/sessions/filters";
import { first, list, oneOf, type Params } from "@/lib/sessions/url";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

// ------------------------------------------------------------
// Filters
// ------------------------------------------------------------

/** "Nouveaux examens" chip (a list so it works like every other filter). */
export type ExamFresh = "NEW";
export const FRESH_LABEL = "Nouveaux examens";

export interface ExamFilters {
  moduleIds: string[];
  years: number[];
  periods: ExamPeriod[];
  sourceKinds: SourceKind[];
  /** The student's progress: Jamais fait / En cours / Fait. */
  status: ExamStatus[];
  fresh: ExamFresh[];
}

/**
 * A catalog exam with what only this student's page knows: "Nouveau" and the
 * progress (`mine` null/undefined while it loads: a status filter then matches nothing).
 */
export type FilterExam = CatalogExam & { isNew?: boolean; mine?: ExamMine | null };

export type ExamFilterKey = keyof ExamFilters;
export const EXAM_FILTER_KEYS: ExamFilterKey[] = ["moduleIds", "years", "periods", "sourceKinds", "status", "fresh"];

export const EMPTY_EXAM_FILTERS: ExamFilters = {
  moduleIds: [],
  years: [],
  periods: [],
  sourceKinds: [],
  status: [],
  fresh: [],
};

/** One chip tapped: adds the value to its filter, or removes it. */
export type ExamFilterToggle =
  | { key: "moduleIds"; value: string }
  | { key: "years"; value: number }
  | { key: "periods"; value: ExamPeriod }
  | { key: "sourceKinds"; value: SourceKind }
  | { key: "status"; value: ExamStatus }
  | { key: "fresh"; value: ExamFresh };

function toggleIn<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

export function toggleExamFilter(f: ExamFilters, t: ExamFilterToggle): ExamFilters {
  switch (t.key) {
    case "moduleIds":
      return { ...f, moduleIds: toggleIn(f.moduleIds, t.value) };
    case "years":
      return { ...f, years: toggleIn(f.years, t.value) };
    case "periods":
      return { ...f, periods: toggleIn(f.periods, t.value) };
    case "sourceKinds":
      return { ...f, sourceKinds: toggleIn(f.sourceKinds, t.value) };
    case "status":
      return { ...f, status: toggleIn(f.status, t.value) };
    case "fresh":
      return { ...f, fresh: toggleIn(f.fresh, t.value) };
  }
}

export interface YearDecade {
  /** First year of the decade (2020). */
  decade: number;
  label: string;
  years: number[];
}

/** Years grouped by decade, newest decade and newest year first (year picker). */
export function groupYearsByDecade(years: number[]): YearDecade[] {
  const groups = new Map<number, number[]>();
  for (const year of [...new Set(years)].sort((a, b) => b - a)) {
    const decade = Math.floor(year / 10) * 10;
    const list = groups.get(decade);
    if (list) list.push(year);
    else groups.set(decade, [year]);
  }
  return [...groups].map(([decade, list]) => ({ decade, label: `Années ${decade}`, years: list }));
}

/** Label of the year picker's button: "Toutes les années", "2024, 2019", "2024, 2019 +2" (newest first). */
export function yearsSummary(chosen: number[], shown = 2): string {
  if (chosen.length === 0) return "Toutes les années";
  const sorted = [...chosen].sort((a, b) => b - a);
  const head = sorted.slice(0, shown).join(", ");
  return sorted.length > shown ? `${head} +${sorted.length - shown}` : head;
}

/** Number of chosen values, for the given filters (all by default). */
export function activeFilterCount(f: ExamFilters, keys: ExamFilterKey[] = EXAM_FILTER_KEYS): number {
  return keys.reduce((n, key) => n + f[key].length, 0);
}

function passes(exam: FilterExam, f: ExamFilters, key: ExamFilterKey): boolean {
  switch (key) {
    case "moduleIds":
      return f.moduleIds.length === 0 || f.moduleIds.includes(exam.moduleId);
    case "years":
      return f.years.length === 0 || f.years.includes(exam.examYear);
    case "periods":
      return f.periods.length === 0 || f.periods.includes(exam.period);
    case "sourceKinds":
      return f.sourceKinds.length === 0 || f.sourceKinds.includes(exam.kind);
    case "status":
      return f.status.length === 0 || (!!exam.mine && f.status.includes(exam.mine.status));
    case "fresh":
      return f.fresh.length === 0 || exam.isNew === true;
  }
}

/** Does the exam pass every filter (except `skip`, for facet counts)? */
export function matchesExamFilters(exam: FilterExam, f: ExamFilters, skip?: ExamFilterKey): boolean {
  return EXAM_FILTER_KEYS.every((key) => key === skip || passes(exam, f, key));
}

// ------------------------------------------------------------
// Search
// ------------------------------------------------------------

/** Accent- and case-insensitive form ("Synthèse" → "synthese"). */
export function normalizeSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Words of the query, normalized, without duplicates. */
export function searchTerms(query: string): string[] {
  return [...new Set(normalizeSearch(query).split(/\s+/).filter(Boolean))];
}

export interface SearchModule {
  id: string;
  name: string;
  courses: { id: string; name: string }[];
}

/** Normalized text an exam is searched in: module, kind, year, period, courses. */
export function examSearchText(exam: CatalogExam, module: SearchModule | undefined): string {
  const courses = module ? module.courses.filter((c) => exam.courseIds.includes(c.id)).map((c) => c.name) : [];
  return normalizeSearch(
    [
      module?.name ?? "",
      SOURCE_KIND_LABELS[exam.kind],
      String(exam.examYear),
      PERIOD_LABELS[exam.period],
      ...courses,
    ].join(" "),
  );
}

/** Search text of every exam, built once per catalog. */
export function buildSearchIndex(exams: CatalogExam[], modules: SearchModule[]): Map<string, string> {
  const byId = new Map(modules.map((m) => [m.id, m]));
  return new Map(exams.map((e) => [e.id, examSearchText(e, byId.get(e.moduleId))]));
}

/** Every word must appear in the exam's text. */
export function matchesSearch(text: string, terms: string[]): boolean {
  return terms.every((term) => text.includes(term));
}

export type ExamMatcher = (exam: FilterExam) => boolean;

/** Matcher for a query, or undefined when there is nothing to search. */
export function searchMatcher(index: Map<string, string>, terms: string[]): ExamMatcher | undefined {
  if (terms.length === 0) return undefined;
  return (exam) => matchesSearch(index.get(exam.id) ?? "", terms);
}

export interface TextSegment {
  text: string;
  match: boolean;
}

/** Splits `text` into matched / unmatched parts, accent-insensitive, for highlighting. */
export function highlightSegments(text: string, terms: string[]): TextSegment[] {
  if (terms.length === 0 || text === "") return [{ text, match: false }];

  // Normalized text + the original index of each normalized character
  let norm = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const n = normalizeSearch(text[i]);
    for (let j = 0; j < n.length; j++) {
      norm += n[j];
      origin.push(i);
    }
  }

  const marked = new Array<boolean>(text.length).fill(false);
  for (const term of terms) {
    for (let at = norm.indexOf(term); at !== -1; at = norm.indexOf(term, at + 1)) {
      for (let k = at; k < at + term.length; k++) marked[origin[k]] = true;
    }
  }

  const segments: TextSegment[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = segments.at(-1);
    if (last && last.match === marked[i]) last.text += text[i];
    else segments.push({ text: text[i], match: marked[i] });
  }
  return segments;
}

// ------------------------------------------------------------
// Facets: each chip's count under the OTHER filters (and the search)
// ------------------------------------------------------------

export interface ExamFacets {
  /** Exams matching everything. */
  total: number;
  byModule: Map<string, number>;
  byYear: Map<number, number>;
  byPeriod: Map<ExamPeriod, number>;
  bySource: Map<SourceKind, number>;
  /** Empty while the progress loads. */
  byStatus: Map<ExamStatus, number>;
  byFresh: Map<ExamFresh, number>;
}

function increment<K>(map: Map<K, number>, key: K) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

export function computeExamFacets(exams: FilterExam[], f: ExamFilters, matches?: ExamMatcher): ExamFacets {
  const facets: ExamFacets = {
    total: 0,
    byModule: new Map(),
    byYear: new Map(),
    byPeriod: new Map(),
    bySource: new Map(),
    byStatus: new Map(),
    byFresh: new Map(),
  };

  for (const exam of exams) {
    if (matches && !matches(exam)) continue;
    const failing = EXAM_FILTER_KEYS.filter((key) => !passes(exam, f, key));
    // Failing two filters: it can't count for any chip
    if (failing.length > 1) continue;
    const only = failing[0];
    const counts = (key: ExamFilterKey) => only === undefined || only === key;

    if (only === undefined) facets.total++;
    if (counts("moduleIds")) increment(facets.byModule, exam.moduleId);
    if (counts("years")) increment(facets.byYear, exam.examYear);
    if (counts("periods")) increment(facets.byPeriod, exam.period);
    if (counts("sourceKinds")) increment(facets.bySource, exam.kind);
    if (counts("status") && exam.mine) increment(facets.byStatus, exam.mine.status);
    if (counts("fresh") && exam.isNew) increment(facets.byFresh, "NEW");
  }
  return facets;
}

// ------------------------------------------------------------
// Sort
// ------------------------------------------------------------

/** "module" keeps Part 2's grouping by module; the others show one flat grid. */
export type ExamSort = "recent" | "oldest" | "period" | "questions" | "module" | "todo" | "score";
export const EXAM_SORTS: ExamSort[] = ["recent", "oldest", "period", "questions", "module", "todo", "score"];
export const DEFAULT_EXAM_SORT: ExamSort = "recent";
export const SORT_LABELS: Record<ExamSort, string> = {
  recent: "Plus récents",
  oldest: "Plus anciens",
  period: "Par période",
  questions: "Plus de questions",
  module: "Par module",
  todo: "Jamais faits d'abord",
  score: "Mon score le plus bas",
};

type Compare = (a: FilterExam, b: FilterExam) => number;

const bySource: Compare = (a, b) => compareKinds(a.kind, b.kind);
const newest: Compare = (a, b) => b.examYear - a.examYear || comparePeriods(a.period, b.period) || bySource(a, b);

const COMPARE: Record<ExamSort, Compare> = {
  recent: newest,
  // Grouped by module in the grid, newest first inside each module
  module: newest,
  oldest: (a, b) => a.examYear - b.examYear || comparePeriods(a.period, b.period) || bySource(a, b),
  period: (a, b) => comparePeriods(a.period, b.period) || b.examYear - a.examYear || bySource(a, b),
  questions: (a, b) => b.questionCount - a.questionCount || newest(a, b),
  todo: (a, b) => statusRank(a) - statusRank(b) || newest(a, b),
  score: (a, b) => scoreRank(a) - scoreRank(b) || newest(a, b),
};

/** Jamais fait, En cours, Fait; unknown (still loading) last. */
function statusRank(e: FilterExam): number {
  return e.mine ? EXAM_STATUSES.indexOf(e.mine.status) : EXAM_STATUSES.length;
}

/** Done exams by score (lowest first), then started, then never done, then unknown. */
function scoreRank(e: FilterExam): number {
  if (!e.mine) return 400;
  if (e.mine.score !== null) return e.mine.score;
  return e.mine.status === "started" ? 200 : 300;
}

export function sortExams<E extends FilterExam>(exams: E[], sort: ExamSort): E[] {
  return [...exams].sort(COMPARE[sort]);
}

// ------------------------------------------------------------
// Empty result: one-tap fixes
// ------------------------------------------------------------

export type ExamRelaxKey = ExamFilterKey | "search";

export interface ExamRelaxSuggestion {
  key: ExamRelaxKey;
  label: string;
  count: number;
}

const RELAX_LABELS: Record<ExamRelaxKey, string> = {
  moduleIds: "Retirer Module",
  years: "Retirer Année",
  periods: "Retirer Période",
  sourceKinds: "Retirer Type d'examen",
  status: "Retirer Statut",
  fresh: `Retirer ${FRESH_LABEL}`,
  search: "Effacer la recherche",
};

/** Up to `max` fixes, each removing one active filter (or the search), best first. */
export function examRelaxSuggestions(
  exams: FilterExam[],
  f: ExamFilters,
  matches?: ExamMatcher,
  max = 3,
): ExamRelaxSuggestion[] {
  const keys: ExamRelaxKey[] = [...EXAM_FILTER_KEYS.filter((key) => f[key].length > 0), ...(matches ? ["search" as const] : [])];
  return keys
    .map((key) => {
      const count = exams.filter((e) =>
        key === "search" ? matchesExamFilters(e, f) : (!matches || matches(e)) && matchesExamFilters(e, f, key),
      ).length;
      return { key, label: RELAX_LABELS[key], count };
    })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, max);
}

// ------------------------------------------------------------
// URL ⇄ state
// ------------------------------------------------------------

export interface ExamUrlState {
  filters: ExamFilters;
  sort: ExamSort;
  query: string;
  /** Chosen exams, in session order. */
  examIds: string[];
}

/** What the year's catalog really holds: everything else in the URL is dropped. */
export interface ExamCatalogIds {
  moduleIds: Set<string>;
  examIds: Set<string>;
  years: Set<number>;
}

export const SEARCH_MAX_LENGTH = 100;

export function catalogIds(exams: CatalogExam[]): ExamCatalogIds {
  return {
    moduleIds: new Set(exams.map((e) => e.moduleId)),
    examIds: new Set(exams.map((e) => e.id)),
    years: new Set(exams.map((e) => e.examYear)),
  };
}

const unique = <T>(values: T[]): T[] => [...new Set(values)];

export function examStateFromParams(params: Params, catalog: ExamCatalogIds): ExamUrlState {
  return {
    filters: {
      moduleIds: unique(list(params.modules)).filter((id) => catalog.moduleIds.has(id)),
      years: unique(list(params.years).filter((y) => /^\d{4}$/.test(y)).map(Number)).filter((y) => catalog.years.has(y)),
      periods: oneOf<ExamPeriod>(PERIOD_ORDER, list(params.periods)),
      // `kind=` (exam type); old `src=` links are ignored
      sourceKinds: oneOf<SourceKind>(SOURCE_KINDS, list(params.kind)),
      status: oneOf<ExamStatus>(EXAM_STATUSES, list(params.status)),
      fresh: first(params.new) === "1" ? ["NEW"] : [],
    },
    sort: oneOf<ExamSort>(EXAM_SORTS, [first(params.sort) ?? ""])[0] ?? DEFAULT_EXAM_SORT,
    query: (first(params.q) ?? "").slice(0, SEARCH_MAX_LENGTH),
    examIds: unique(list(params.exams)).filter((id) => catalog.examIds.has(id)).slice(0, MAX_SESSION_EXAMS),
  };
}

/** Query string for the page, keeping the selected year. */
export function examStateToSearch(yearSlug: string, s: ExamUrlState): string {
  const params = new URLSearchParams({ year: yearSlug });
  const { filters: f } = s;
  if (f.moduleIds.length > 0) params.set("modules", f.moduleIds.join(","));
  if (f.years.length > 0) params.set("years", f.years.join(","));
  if (f.periods.length > 0) params.set("periods", f.periods.join(","));
  if (f.sourceKinds.length > 0) params.set("kind", f.sourceKinds.join(","));
  if (f.status.length > 0) params.set("status", f.status.join(","));
  if (f.fresh.length > 0) params.set("new", "1");
  if (s.sort !== DEFAULT_EXAM_SORT) params.set("sort", s.sort);
  if (s.query.trim() !== "") params.set("q", s.query.trim());
  if (s.examIds.length > 0) params.set("exams", s.examIds.join(","));
  return `?${params.toString()}`;
}
