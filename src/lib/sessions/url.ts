// The builder's selection lives in the query string so refresh and the back
// button keep it. Everything read from the URL is only a request: unknown
// values are dropped against the year's real courses and enums.

import type { QuestionKind } from "@/lib/question-types";
import {
  EMPTY_FILTERS,
  QUESTION_KINDS,
  QUESTION_POOLS,
  SOURCE_KINDS,
  type QuestionFilters,
  type QuestionPool,
  type SourceKind,
} from "@/lib/sessions/filters";

export type Params = Record<string, string | string[] | undefined>;

export function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Comma-separated values ("a,b,c"), trimmed, empty ones dropped. */
export function list(value: string | string[] | undefined): string[] {
  return (first(value) ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}

function yearOf(value: string | string[] | undefined): number | null {
  const raw = first(value);
  if (!raw || !/^\d{4}$/.test(raw)) return null;
  return Number(raw);
}

/** The allowed values among `values`, without duplicates. */
export function oneOf<T extends string>(allowed: readonly T[], values: string[]): T[] {
  return [...new Set(values.filter((v): v is T => (allowed as readonly string[]).includes(v)))];
}

/**
 * Filters from the URL. `course` (single, from the dashboard's "S'entraîner")
 * is merged into `courses`.
 */
export function filtersFromParams(params: Params, yearCourseIds: Set<string>): QuestionFilters {
  const courseIds = [...new Set([...list(params.courses), ...list(params.course)])].filter((id) => yearCourseIds.has(id));
  const pool = oneOf<QuestionPool>(QUESTION_POOLS, [first(params.pool) ?? ""])[0] ?? "ALL";
  let yearFrom = yearOf(params.from);
  let yearTo = yearOf(params.to);
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) [yearFrom, yearTo] = [yearTo, yearFrom];

  return {
    ...EMPTY_FILTERS,
    courseIds,
    pool,
    types: oneOf<QuestionKind>(QUESTION_KINDS, list(params.types)),
    yearFrom,
    yearTo,
    // `kind=` (exam type); links from before faculty spaces used `src=`: ignored
    sourceKinds: oneOf<SourceKind>(SOURCE_KINDS, list(params.kind)),
  };
}

/** Query string for the filters, keeping the selected year. */
export function filtersToSearch(yearSlug: string, f: QuestionFilters): string {
  const params = new URLSearchParams({ year: yearSlug });
  if (f.courseIds.length > 0) params.set("courses", f.courseIds.join(","));
  if (f.pool !== "ALL") params.set("pool", f.pool);
  if (f.types.length > 0) params.set("types", f.types.join(","));
  if (f.yearFrom !== null) params.set("from", String(f.yearFrom));
  if (f.yearTo !== null) params.set("to", String(f.yearTo));
  if (f.sourceKinds.length > 0) params.set("kind", f.sourceKinds.join(","));
  return `?${params.toString()}`;
}
