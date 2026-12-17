// Pure session-builder logic (no Prisma import): shared by the server, the client and tests.

import type { QuestionKind } from "@/lib/question-types";

export const QUESTION_KINDS: QuestionKind[] = ["QCM", "QCS", "QROC", "CAS_CLINIQUE"];

/** Kind of exam (the city is the exam's faculty). */
export type SourceKind = "EXTERNAT" | "RESIDANAT";
export const SOURCE_KINDS: SourceKind[] = ["EXTERNAT", "RESIDANAT"];
export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  EXTERNAT: "Externat",
  RESIDANAT: "Résidanat",
};

/** Label of an exam kind; unknown values are shown as they are. */
export function kindLabel(kind: string): string {
  return SOURCE_KIND_LABELS[kind as SourceKind] ?? kind;
}

/** Which questions: every one, never answered, latest answer wrong, favorites. */
export type QuestionPool = "ALL" | "UNSEEN" | "MISTAKES" | "FAVORITES";
export const QUESTION_POOLS: QuestionPool[] = ["ALL", "UNSEEN", "MISTAKES", "FAVORITES"];
export const POOL_LABELS: Record<QuestionPool, string> = {
  ALL: "Toutes",
  UNSEEN: "Jamais vues",
  MISTAKES: "Mes erreurs",
  FAVORITES: "Favoris",
};

/** Everything that decides which questions match (empty list / null = no restriction). */
export interface QuestionFilters {
  courseIds: string[];
  pool: QuestionPool;
  types: QuestionKind[];
  yearFrom: number | null;
  yearTo: number | null;
  sourceKinds: SourceKind[];
}

export const EMPTY_FILTERS: QuestionFilters = {
  courseIds: [],
  pool: "ALL",
  types: [],
  yearFrom: null,
  yearTo: null,
  sourceKinds: [],
};

// ------------------------------------------------------------
// Question groups: per-user counts sent once with the page
// ------------------------------------------------------------

/**
 * Published questions of the year, counted by the database per combination of
 * course × kind × exam year × source kind × the student's own state.
 * A question in a clinical case has kind CAS_CLINIQUE.
 */
export interface QuestionGroup {
  courseId: string;
  kind: QuestionKind;
  examYear: number;
  sourceKind: SourceKind;
  /** Answered at least once by the student. */
  seen: boolean;
  /** The student's latest answer was wrong. */
  wrong: boolean;
  favorite: boolean;
  count: number;
}

type Dimension = "course" | "pool" | "type" | "year" | "source";

function inPool(g: QuestionGroup, pool: QuestionPool): boolean {
  if (pool === "UNSEEN") return !g.seen;
  if (pool === "MISTAKES") return g.wrong;
  if (pool === "FAVORITES") return g.favorite;
  return true;
}

/** Does the group pass every filter except `ignore`? */
export function groupMatches(g: QuestionGroup, f: QuestionFilters, ignore?: Dimension): boolean {
  if (ignore !== "course" && !f.courseIds.includes(g.courseId)) return false;
  if (ignore !== "pool" && !inPool(g, f.pool)) return false;
  if (ignore !== "type" && f.types.length > 0 && !f.types.includes(g.kind)) return false;
  if (ignore !== "year" && f.yearFrom !== null && g.examYear < f.yearFrom) return false;
  if (ignore !== "year" && f.yearTo !== null && g.examYear > f.yearTo) return false;
  if (ignore !== "source" && f.sourceKinds.length > 0 && !f.sourceKinds.includes(g.sourceKind)) return false;
  return true;
}

function sumWhere(groups: QuestionGroup[], keep: (g: QuestionGroup) => boolean): number {
  let n = 0;
  for (const g of groups) if (keep(g)) n += g.count;
  return n;
}

function countBy<K extends string | number>(
  groups: QuestionGroup[],
  keep: (g: QuestionGroup) => boolean,
  key: (g: QuestionGroup) => K,
): Map<K, number> {
  const counts = new Map<K, number>();
  for (const g of groups) {
    if (!keep(g)) continue;
    const k = key(g);
    counts.set(k, (counts.get(k) ?? 0) + g.count);
  }
  return counts;
}

/** Facet counts shown next to each choice (each facet ignores its own filter). */
export interface Facets {
  /** Matching questions, before completing clinical cases. */
  total: number;
  byCourse: Map<string, number>;
  byPool: Map<QuestionPool, number>;
  byType: Map<QuestionKind, number>;
  byYear: Map<number, number>;
  bySource: Map<SourceKind, number>;
}

export function computeFacets(groups: QuestionGroup[], f: QuestionFilters): Facets {
  // With no course chosen, the other facets describe the whole year
  const scoped: QuestionFilters = f.courseIds.length > 0 ? f : { ...f, courseIds: [...new Set(groups.map((g) => g.courseId))] };
  return {
    total: sumWhere(groups, (g) => groupMatches(g, f)),
    byCourse: countBy(groups, (g) => groupMatches(g, f, "course"), (g) => g.courseId),
    byPool: new Map(QUESTION_POOLS.map((p) => [p, sumWhere(groups, (g) => groupMatches(g, { ...scoped, pool: p }))])),
    byType: countBy(groups, (g) => groupMatches(g, scoped, "type"), (g) => g.kind),
    byYear: countBy(groups, (g) => groupMatches(g, scoped, "year"), (g) => g.examYear),
    bySource: countBy(groups, (g) => groupMatches(g, scoped, "source"), (g) => g.sourceKind),
  };
}

/** Min and max exam year present in the groups (null when empty). */
export function examYearBounds(groups: QuestionGroup[]): { min: number; max: number } | null {
  if (groups.length === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const g of groups) {
    min = Math.min(min, g.examYear);
    max = Math.max(max, g.examYear);
  }
  return { min, max };
}

// ------------------------------------------------------------
// Smart empty state: which single filter to remove
// ------------------------------------------------------------

export type RelaxKey = "pool" | "type" | "year" | "source";

export interface RelaxSuggestion {
  key: RelaxKey;
  label: string;
  count: number;
}

const RELAX_LABELS: Record<RelaxKey, string> = {
  pool: "Toutes les questions",
  type: "Tous les types",
  year: "Toutes les années",
  source: "Tous les types d'examen",
};

/** Exam years inside the Depuis / Jusqu'à range (a missing bound is open). */
export function yearsInRange(years: number[], from: number | null, to: number | null): number[] {
  return years.filter((y) => (from === null || y >= from) && (to === null || y <= to));
}

export interface YearRangeSummary {
  /** "Toutes les années", "2024" or "2010 → 2024 · 15 ans". */
  label: string;
  /** Questions of the range's years under the other filters. */
  questions: number;
  /** Years of the range, newest first (rows of "Voir par année"). */
  years: number[];
}

/** One-line summary of the "Années" filter (replaces the histogram). */
export function yearRangeSummary(
  examYears: number[],
  counts: Map<number, number>,
  from: number | null,
  to: number | null,
): YearRangeSummary {
  const years = yearsInRange(examYears, from, to).sort((a, b) => b - a);
  const questions = years.reduce((sum, y) => sum + (counts.get(y) ?? 0), 0);
  if (from === null && to === null) return { label: "Toutes les années", questions, years };
  if (years.length === 0) return { label: "Aucune année", questions, years };
  if (years.length === 1) return { label: String(years[0]), questions, years };
  const n = years.length;
  return { label: `${years[n - 1]} → ${years[0]} · ${n} ans`, questions, years };
}

export function relaxFilter(f: QuestionFilters, key: RelaxKey): QuestionFilters {
  if (key === "pool") return { ...f, pool: "ALL" };
  if (key === "type") return { ...f, types: [] };
  if (key === "year") return { ...f, yearFrom: null, yearTo: null };
  return { ...f, sourceKinds: [] };
}

function isActive(f: QuestionFilters, key: RelaxKey): boolean {
  if (key === "pool") return f.pool !== "ALL";
  if (key === "type") return f.types.length > 0;
  if (key === "year") return f.yearFrom !== null || f.yearTo !== null;
  return f.sourceKinds.length > 0;
}

/** Up to 3 active filters whose removal alone gives questions, best first. */
export function relaxSuggestions(groups: QuestionGroup[], f: QuestionFilters): RelaxSuggestion[] {
  if (f.courseIds.length === 0) return [];
  return (["source", "year", "type", "pool"] as RelaxKey[])
    .filter((key) => isActive(f, key))
    .map((key) => ({ key, label: RELAX_LABELS[key], count: sumWhere(groups, (g) => groupMatches(g, relaxFilter(f, key))) }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
}

// ------------------------------------------------------------
// Time estimate and slider
// ------------------------------------------------------------

const MINUTES_PER_QUESTION = 1.5;
const MINUTES_PER_CASE_QUESTION = 3;

/** Estimated minutes for `count` questions, assuming the same share of clinical-case questions. */
export function estimateMinutes(count: number, caseShare: number): number {
  const share = Math.min(1, Math.max(0, caseShare));
  return Math.ceil(count * (share * MINUTES_PER_CASE_QUESTION + (1 - share) * MINUTES_PER_QUESTION));
}

/** "45 min", "1 h", "3 h 40". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** Most questions a "session par questions" can hold. */
export const MAX_SESSION_QUESTIONS = 350;

/** Most questions the student can keep from `total` matching ones. */
export function questionCap(total: number): number {
  return Math.min(total, MAX_SESSION_QUESTIONS);
}

/** The slider value actually used: all questions (up to the cap) unless the student chose a number. */
export function effectiveLimit(chosen: number | null, total: number): number {
  const cap = questionCap(total);
  if (chosen === null) return cap;
  return Math.max(Math.min(chosen, cap), Math.min(1, cap));
}
