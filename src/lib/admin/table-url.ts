// Admin tables keep their search, filters, sort and page in the URL, so a refresh
// or a shared link restores the view (same idea as the exam catalog). Everything
// read from the URL is only a request: unknown values are dropped.

import { first, list, oneOf, type Params } from "@/lib/sessions/url";

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

const MAX_QUERY_LENGTH = 100;

export interface TableConfig<S extends string, F extends string> {
  sorts: readonly S[];
  defaultSort: S;
  /** Allowed values per filter key; `null` = free ids (checked by the service). */
  filters: Record<F, readonly string[] | null>;
}

export interface TableState<S extends string, F extends string> {
  q: string;
  sort: S;
  page: number;
  size: PageSize;
  filters: Record<F, string[]>;
}

function positiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d{1,6}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}

export function tableStateFromParams<S extends string, F extends string>(
  params: Params,
  config: TableConfig<S, F>,
): TableState<S, F> {
  const size = PAGE_SIZES.find((s) => String(s) === first(params.size)) ?? PAGE_SIZES[0];
  const sort = oneOf(config.sorts, [first(params.sort) ?? ""])[0] ?? config.defaultSort;
  const filters = {} as Record<F, string[]>;
  for (const key of Object.keys(config.filters) as F[]) {
    const allowed = config.filters[key];
    const values = list(params[key]);
    filters[key] = allowed ? oneOf(allowed, values) : [...new Set(values)];
  }
  return {
    q: (first(params.q) ?? "").trim().slice(0, MAX_QUERY_LENGTH),
    sort,
    page: positiveInt(first(params.page)) ?? 1,
    size,
    filters,
  };
}

/** Query string of the state (defaults left out), keeping `extra` params such as `tab`. */
export function tableStateToSearch<S extends string, F extends string>(
  state: TableState<S, F>,
  config: TableConfig<S, F>,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams(extra);
  if (state.q) params.set("q", state.q);
  for (const key of Object.keys(config.filters) as F[]) {
    if (state.filters[key].length > 0) params.set(key, state.filters[key].join(","));
  }
  if (state.sort !== config.defaultSort) params.set("sort", state.sort);
  if (state.size !== PAGE_SIZES[0]) params.set("size", String(state.size));
  if (state.page > 1) params.set("page", String(state.page));
  const search = params.toString();
  return search ? `?${search}` : "";
}

/** True when search or a filter narrows the list (row order then isn't the real order). */
export function isTableFiltered<S extends string, F extends string>(state: TableState<S, F>): boolean {
  return state.q !== "" || Object.values<string[]>(state.filters).some((v) => v.length > 0);
}

export interface PageWindow {
  page: number;
  pageCount: number;
  skip: number;
  take: number;
  /** "1–25 sur 36" bounds (from = 0 when empty). */
  from: number;
  to: number;
}

/** Clamps the page to the existing ones and gives the slice to read. */
export function pageWindow(total: number, page: number, size: number): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pageCount);
  const skip = (current - 1) * size;
  return {
    page: current,
    pageCount,
    skip,
    take: size,
    from: total === 0 ? 0 : skip + 1,
    to: Math.min(total, skip + size),
  };
}
