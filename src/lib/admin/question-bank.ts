// Question bank of a faculty (admin part 7): tabs, filters, saved views and keyboard
// moves. Pure: the URL is only a request, unknown values are dropped; the
// service turns the state into one SQL query.

import { tableStateFromParams, tableStateToSearch, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";

// ------------------------------------------------------------
// Tabs
// ------------------------------------------------------------

/** Same tabs in the admin panel and in "Mes questions" (the workspace lists one author). */
export const BANK_TABS = ["all", "trash"] as const;
export type BankTab = (typeof BANK_TABS)[number];

export function bankTabFromParams(params: Params): BankTab {
  return oneOf(BANK_TABS, [first(params.tab) ?? ""])[0] ?? "all";
}

export const BANK_TAB_LABELS: Record<BankTab, string> = { all: "Toutes", trash: "Corbeille" };

// ------------------------------------------------------------
// Table state (tab "Toutes")
// ------------------------------------------------------------

/** QCM / QCS / QROC = standalone questions of that type; CASE = questions of a clinical case. */
export const BANK_TYPES = ["QCM", "QCS", "QROC", "CASE"] as const;
export type BankType = (typeof BANK_TYPES)[number];

export const BANK_TYPE_LABELS: Record<BankType, string> = { QCM: "QCM", QCS: "QCS", QROC: "QROC", CASE: "Dans un cas" };

/** Content checks: every chosen one must hold (they narrow, unlike the other filters). */
export const BANK_FLAGS = ["noExplanation", "image", "reported"] as const;
export type BankFlag = (typeof BANK_FLAGS)[number];

export const BANK_FLAG_LABELS: Record<BankFlag, string> = {
  noExplanation: "Sans explication",
  image: "Avec image",
  reported: "Signalée",
};

export const BANK_SORTS = ["updated", "created", "oldest"] as const;
export type BankSort = (typeof BANK_SORTS)[number];

export const BANK_SORT_LABELS: Record<BankSort, string> = {
  updated: "Modifiées récemment",
  created: "Créées récemment",
  oldest: "Plus anciennes",
};

export const BANK_FILTERS = ["level", "module", "course", "exam", "kind", "type", "author", "flag"] as const;
export type BankFilter = (typeof BANK_FILTERS)[number];

export const BANK_TABLE: TableConfig<BankSort, BankFilter> = {
  sorts: BANK_SORTS,
  defaultSort: "updated",
  filters: {
    level: null,
    module: null,
    course: null,
    exam: null,
    kind: SOURCE_KINDS,
    type: BANK_TYPES,
    author: null,
    flag: BANK_FLAGS,
  },
};

/** Date range keys in the URL ("YYYY-MM-DD", Algiers days, both ends included). */
export const BANK_DATE_KEYS = ["createdFrom", "createdTo", "updatedFrom", "updatedTo"] as const;
export type BankDateKey = (typeof BANK_DATE_KEYS)[number];

export type BankDates = Record<BankDateKey, string | null>;

export interface BankState extends TableState<BankSort, BankFilter> {
  dates: BankDates;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day ("2026-02-30" is refused). */
export function validDay(raw: string | undefined): string | null {
  if (!raw || !DAY.test(raw)) return null;
  const [y, m, d] = raw.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? raw : null;
}

export function bankStateFromParams(params: Params): BankState {
  const table = tableStateFromParams(params, BANK_TABLE);
  const dates = Object.fromEntries(BANK_DATE_KEYS.map((key) => [key, validDay(first(params[key]))])) as BankDates;
  return { ...table, dates };
}

export function bankStateToSearch(state: BankState, extra: Record<string, string> = {}): string {
  const withDates = { ...extra };
  for (const key of BANK_DATE_KEYS) if (state.dates[key]) withDates[key] = state.dates[key]!;
  return tableStateToSearch(state, BANK_TABLE, withDates);
}

export function countActiveDates(dates: BankDates): number {
  return BANK_DATE_KEYS.filter((key) => dates[key] !== null).length;
}

// ------------------------------------------------------------
// Search
// ------------------------------------------------------------

/** Shortest id prefix "#…" jumps to (ids are cuids, 25 characters). */
export const MIN_ID_PREFIX = 6;

/** "#cmx1abc…" → the id (or its first characters); null for a text search. */
export function idQuery(q: string): string | null {
  const match = /^#\s*([a-z0-9]+)$/i.exec(q.trim());
  return match && match[1].length >= MIN_ID_PREFIX ? match[1].toLowerCase() : null;
}

/** A search word inside a LIKE pattern: `%` and `_` are literal. */
export function likeContains(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

// ------------------------------------------------------------
// Days in Algiers time (UTC+1 all year)
// ------------------------------------------------------------

const ALGIERS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** First instant of an Algiers day. */
export function algiersDayStart(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - ALGIERS_OFFSET_MS);
}

/** First instant after an Algiers day (an inclusive "to" becomes an exclusive bound). */
export function algiersDayEnd(day: string): Date {
  return new Date(algiersDayStart(day).getTime() + DAY_MS);
}

// ------------------------------------------------------------
// Saved views (one-click filter sets, R6)
// ------------------------------------------------------------

export const SAVED_VIEW_KEYS = ["noExplanation", "reported"] as const;
export type SavedViewKey = (typeof SAVED_VIEW_KEYS)[number];

export interface SavedView {
  key: SavedViewKey;
  label: string;
  /** The URL params of the view (everything else is cleared). */
  params: Record<string, string>;
}

/** "Mes questions" offers this one (reports have their own page). */
export const EDITOR_VIEW_KEYS: readonly SavedViewKey[] = ["noExplanation"];

/** The saved views, optionally only some of them. */
export function savedViews(keys: readonly SavedViewKey[] = SAVED_VIEW_KEYS): SavedView[] {
  const all: SavedView[] = [
    { key: "noExplanation", label: "Sans explication", params: { flag: "noExplanation" } },
    { key: "reported", label: "Signalées", params: { flag: "reported" } },
  ];
  return all.filter((view) => keys.includes(view.key));
}

/** Params a saved view leaves as they are (tab, page size, search). */
const VIEW_KEPT_KEYS = ["tab", "size", "q", "page"];

/** The view the URL shows exactly (same filters, nothing more; search and page aside), if any. */
export function activeSavedView(params: Params, keys: readonly SavedViewKey[] = SAVED_VIEW_KEYS): SavedViewKey | null {
  const present = Object.entries(params).filter(([key, value]) => !VIEW_KEPT_KEYS.includes(key) && first(value));
  for (const view of savedViews(keys)) {
    const wanted = Object.entries(view.params);
    if (present.length === wanted.length && wanted.every(([key, value]) => first(params[key]) === value)) return view.key;
  }
  return null;
}

// ------------------------------------------------------------
// Bulk actions
// ------------------------------------------------------------

export const BULK_LIMIT = 200;

export const BULK_ACTIONS = ["changeCourse", "delete"] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];

/** The module every selected row shares (course change needs one), else null. */
export function sharedModule(rows: readonly { moduleId: string }[]): string | null {
  const ids = new Set(rows.map((r) => r.moduleId));
  return ids.size === 1 ? [...ids][0] : null;
}

// ------------------------------------------------------------
// Keyboard moves in an inbox (reports, comments, payments)
// ------------------------------------------------------------

/** After an item leaves the queue: the one that took its place, else the one before, else none. */
export function nextAfterRemoval(ids: readonly string[], removed: string): string | null {
  const index = ids.indexOf(removed);
  if (index < 0) return ids[0] ?? null;
  return ids[index + 1] ?? ids[index - 1] ?? null;
}

/** J / K inside the queue (stays on the ends). */
export function stepIn(ids: readonly string[], current: string | null, step: 1 | -1): string | null {
  if (ids.length === 0) return null;
  const index = current ? ids.indexOf(current) : -1;
  if (index < 0) return ids[0];
  return ids[Math.min(ids.length - 1, Math.max(0, index + step))];
}
