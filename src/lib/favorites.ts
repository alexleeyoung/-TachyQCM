// Favorites page: search, filters, facets and URL state. Pure and unit-tested; everything runs on
// the client over the year's favorites (lists are small), like the exam catalog.
//
// Rule shared with the builders: nothing chosen = no restriction, several values = OR inside a
// filter, filters combine with AND.

import type { QuestionKind } from "@/lib/question-types";
import { normalizeSearch, searchTerms } from "@/lib/sessions/exam-filters";
import { QUESTION_KINDS } from "@/lib/sessions/filters";
import { first, list, oneOf, type Params } from "@/lib/sessions/url";
import type { FavoriteModule, FavoriteRow } from "@/types/favorites";

/** Rows shown before "Voir plus". */
export const FAVORITES_PAGE = 30;
/** Favorites loaded per year (a student rarely has a few hundred). */
export const FAVORITES_MAX = 1000;
export const FAVORITES_SEARCH_MAX = 100;

export interface FavoritesFilters {
  moduleIds: string[];
  types: QuestionKind[];
  query: string;
}

export const EMPTY_FAVORITES_FILTERS: FavoritesFilters = { moduleIds: [], types: [], query: "" };

/** Normalized text a favorite is searched in: statement, course, module, exam, note. */
export function favoriteSearchText(row: FavoriteRow): string {
  return normalizeSearch([row.excerpt, row.courseName, row.moduleName, row.examLabel, row.note ?? ""].join(" "));
}

export function buildFavoritesIndex(rows: FavoriteRow[]): Map<string, string> {
  return new Map(rows.map((r) => [r.questionId, favoriteSearchText(r)]));
}

type FilterKey = "moduleIds" | "types";

function matches(row: FavoriteRow, f: FavoritesFilters, terms: string[], index: Map<string, string>, skip?: FilterKey): boolean {
  if (skip !== "moduleIds" && f.moduleIds.length > 0 && !f.moduleIds.includes(row.moduleId)) return false;
  if (skip !== "types" && f.types.length > 0 && !f.types.includes(row.kind)) return false;
  if (terms.length > 0) {
    const text = index.get(row.questionId) ?? favoriteSearchText(row);
    if (!terms.every((t) => text.includes(t))) return false;
  }
  return true;
}

/** Rows matching the filters and the search, in the given order. */
export function filterFavorites(rows: FavoriteRow[], f: FavoritesFilters, index: Map<string, string>): FavoriteRow[] {
  const terms = searchTerms(f.query);
  return rows.filter((r) => matches(r, f, terms, index));
}

export interface FavoritesFacets {
  byModule: Map<string, number>;
  byType: Map<QuestionKind, number>;
}

/** Each chip counted under the other filter and the search. */
export function computeFavoritesFacets(rows: FavoriteRow[], f: FavoritesFilters, index: Map<string, string>): FavoritesFacets {
  const terms = searchTerms(f.query);
  const byModule = new Map<string, number>();
  const byType = new Map<QuestionKind, number>();
  for (const r of rows) {
    if (matches(r, f, terms, index, "moduleIds")) byModule.set(r.moduleId, (byModule.get(r.moduleId) ?? 0) + 1);
    if (matches(r, f, terms, index, "types")) byType.set(r.kind, (byType.get(r.kind) ?? 0) + 1);
  }
  return { byModule, byType };
}

export function isFiltered(f: FavoritesFilters): boolean {
  return f.moduleIds.length > 0 || f.types.length > 0 || f.query.trim() !== "";
}

export function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

/** The URL is only a request: unknown modules and types are dropped. */
export function favoritesStateFromParams(params: Params, modules: FavoriteModule[]): FavoritesFilters {
  const known = modules.map((m) => m.id);
  return {
    moduleIds: oneOf(known, list(params.module)),
    types: oneOf(QUESTION_KINDS, list(params.type)),
    query: (first(params.q) ?? "").slice(0, FAVORITES_SEARCH_MAX),
  };
}

/**
 * What the page shows: the module cards first, the list once a module is chosen (`?module=`) or
 * every favorite was asked for (`?all=1`).
 */
export type FavoritesStep = { view: "modules" } | { view: "list"; all: boolean };

export function favoritesStepFromParams(params: Params, f: Pick<FavoritesFilters, "moduleIds">): FavoritesStep {
  if (first(params.all) === "1") return { view: "list", all: true };
  if (f.moduleIds.length > 0) return { view: "list", all: false };
  return { view: "modules" };
}

/** One module card: its favorites, the types among them and the latest one starred. */
export interface FavoriteModuleSummary {
  id: string;
  name: string;
  /** Position among the year's modules with favorites (tile color). */
  index: number;
  count: number;
  kinds: QuestionKind[];
  /** ISO */
  lastAddedAt: string;
}

/** Modules with at least one favorite, in the year's order. */
export function summarizeFavoriteModules(modules: FavoriteModule[], rows: FavoriteRow[]): FavoriteModuleSummary[] {
  const byModule = new Map<string, FavoriteRow[]>();
  for (const r of rows) byModule.set(r.moduleId, [...(byModule.get(r.moduleId) ?? []), r]);
  return modules.flatMap((m, index) => {
    const list = byModule.get(m.id);
    if (!list) return [];
    return [
      {
        id: m.id,
        name: m.name,
        index,
        count: list.length,
        kinds: QUESTION_KINDS.filter((k) => list.some((r) => r.kind === k)),
        lastAddedAt: list.reduce((latest, r) => (r.createdAt > latest ? r.createdAt : latest), list[0].createdAt),
      },
    ];
  });
}

/** `?year=3a&module=…&type=QCM&q=…` (`all=1` for every module), defaults left out. */
export function favoritesStateToSearch(yearSlug: string, f: FavoritesFilters, step: FavoritesStep = { view: "list", all: false }): string {
  const params = new URLSearchParams({ year: yearSlug });
  if (step.view === "modules") return `?${params.toString()}`;
  if (step.all) params.set("all", "1");
  if (f.moduleIds.length > 0) params.set("module", f.moduleIds.join(","));
  if (f.types.length > 0) params.set("type", f.types.join(","));
  if (f.query.trim() !== "") params.set("q", f.query.trim());
  return `?${params.toString()}`;
}

const DAY_MONTH = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Africa/Algiers" });

/** "Favoris – 14 déc." (deduped by the server like every session name). */
export function favoritesSessionName(now: Date): string {
  return `Favoris – ${DAY_MONTH.format(now)}`;
}
