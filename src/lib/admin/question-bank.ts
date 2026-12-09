// Question bank of a faculty (admin part 7): tabs, filters, saved views and the review
// queue's keyboard. Pure: the URL is only a request, unknown values are dropped; the
// service turns the state into one SQL query.

import { tableStateFromParams, tableStateToSearch, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { algiersDay } from "@/lib/streak";

// ------------------------------------------------------------
// Tabs
// ------------------------------------------------------------

export const BANK_TABS = ["all", "review", "trash"] as const;
export type BankTab = (typeof BANK_TABS)[number];

export function bankTabFromParams(params: Params): BankTab {
  return oneOf(BANK_TABS, [first(params.tab) ?? ""])[0] ?? "all";
}

export function bankTabLabels(counts: Record<BankTab, number>): Record<BankTab, string> {
  return { all: "Toutes", review: `À relire (${counts.review})`, trash: "Corbeille" };
}

/** "Mes questions" of the sub admin workspace (redaction part 2): their own questions only. */
export const EDITOR_BANK_TABS = ["all", "sentBack", "trash"] as const;
export type EditorBankTab = (typeof EDITOR_BANK_TABS)[number];

/** A tab the bank service lists (admin and workspace tabs together). */
export type BankListTab = BankTab | EditorBankTab;

export function editorBankTabFromParams(params: Params): EditorBankTab {
  return oneOf(EDITOR_BANK_TABS, [first(params.tab) ?? ""])[0] ?? "all";
}

export function editorBankTabLabels(counts: Record<EditorBankTab, number>): Record<EditorBankTab, string> {
  return { all: "Toutes", sentBack: `Renvoyées (${counts.sentBack})`, trash: "Corbeille" };
}

// ------------------------------------------------------------
// Status of a question as the bank shows it
// ------------------------------------------------------------

export const BANK_STATUSES = ["published", "draft", "review", "sentBack"] as const;
export type BankStatus = (typeof BANK_STATUSES)[number];

export const BANK_STATUS_LABELS: Record<BankStatus, string> = {
  published: "Publiée",
  draft: "Brouillon",
  review: "En relecture",
  sentBack: "Renvoyée",
};

/**
 * "Prête à relire" (redaction part 2, S3): a draft is in the review queue once its author
 * sent it. Drafts of admins count as ready (they don't need the step), and so do drafts
 * whose author's account is gone (nobody could send them anymore).
 */
export function isReadyForReview(q: { readyForReviewAt: Date | string | null; authorRole: "ADMIN" | "SUB_ADMIN" | "USER" | null }): boolean {
  return q.readyForReviewAt !== null || q.authorRole === null || q.authorRole === "ADMIN";
}

/**
 * Published; a draft sent back (it still carries the reviewer's comment); a draft waiting
 * in the review queue ("En relecture"); else a working draft.
 */
export function bankStatus(q: { status: "DRAFT" | "PUBLISHED"; reviewNote: string | null; ready: boolean }): BankStatus {
  if (q.status === "PUBLISHED") return "published";
  if (q.reviewNote) return "sentBack";
  return q.ready ? "review" : "draft";
}

/** In the review queue: a ready draft nobody sent back (or that its author saved again since). */
export function isAwaitingReview(q: { status: "DRAFT" | "PUBLISHED"; reviewNote: string | null; deletedAt: Date | string | null; ready: boolean }): boolean {
  return q.status === "DRAFT" && !q.reviewNote && q.deletedAt === null && q.ready;
}

/**
 * What the author's save does to the draft's place in the queue: a ready draft stays
 * ready; "Enregistrer et envoyer en relecture" sends it; fixing a sent-back draft answers
 * the comment, so it goes back to the queue (decision: no second click needed).
 */
export function readyAfterSave(q: { readyForReviewAt: Date | null; wasSentBack: boolean; sendToReview: boolean }, now: Date): Date | null {
  if (q.readyForReviewAt) return q.readyForReviewAt;
  return q.sendToReview || q.wasSentBack ? now : null;
}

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

export const BANK_FILTERS = ["level", "module", "course", "exam", "kind", "type", "status", "author", "flag"] as const;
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
    status: BANK_STATUSES,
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

/** The Algiers day `days` before `now`. */
export function daysAgo(now: Date, days: number): string {
  return algiersDay(new Date(now.getTime() - days * DAY_MS));
}

// ------------------------------------------------------------
// Saved views (one-click filter sets, R6)
// ------------------------------------------------------------

export const SAVED_VIEW_KEYS = ["noExplanation", "oldDrafts", "reported"] as const;
export type SavedViewKey = (typeof SAVED_VIEW_KEYS)[number];

export interface SavedView {
  key: SavedViewKey;
  label: string;
  /** The URL params of the view (everything else is cleared). */
  params: Record<string, string>;
}

/** Drafts older than this are "Brouillons de plus de 7 jours". */
export const OLD_DRAFT_DAYS = 7;

/** "Mes questions" offers these two (reports come with redaction part 3). */
export const EDITOR_VIEW_KEYS: readonly SavedViewKey[] = ["noExplanation", "oldDrafts"];

/** The views as of `now` (the 7-day bound moves with the date), optionally only some of them. */
export function savedViews(now: Date, keys: readonly SavedViewKey[] = SAVED_VIEW_KEYS): SavedView[] {
  const all: SavedView[] = [
    { key: "noExplanation", label: "Sans explication", params: { flag: "noExplanation" } },
    {
      key: "oldDrafts",
      label: `Brouillons de plus de ${OLD_DRAFT_DAYS} jours`,
      // Working drafts and drafts waiting in the queue (not the sent-back ones: they have their tab)
      params: { status: "draft,review", createdTo: daysAgo(now, OLD_DRAFT_DAYS + 1), sort: "oldest" },
    },
    { key: "reported", label: "Signalées", params: { flag: "reported" } },
  ];
  return all.filter((view) => keys.includes(view.key));
}

/** Params a saved view leaves as they are (tab, page size, search). */
const VIEW_KEPT_KEYS = ["tab", "size", "q", "page"];

/** The view the URL shows exactly (same filters, nothing more; search and page aside), if any. */
export function activeSavedView(params: Params, now: Date, keys: readonly SavedViewKey[] = SAVED_VIEW_KEYS): SavedViewKey | null {
  const present = Object.entries(params).filter(([key, value]) => !VIEW_KEPT_KEYS.includes(key) && first(value));
  for (const view of savedViews(now, keys)) {
    const wanted = Object.entries(view.params);
    if (present.length === wanted.length && wanted.every(([key, value]) => first(params[key]) === value)) return view.key;
  }
  return null;
}

// ------------------------------------------------------------
// Bulk actions
// ------------------------------------------------------------

export const BULK_LIMIT = 200;

export const BULK_ACTIONS = ["publish", "unpublish", "changeCourse", "delete", "sendToReview"] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];

/** Rows "Envoyer en relecture" would send: working drafts (not the sent-back or already ready ones). */
export function sendableCount(rows: readonly { status: "DRAFT" | "PUBLISHED"; reviewNote: string | null; ready: boolean }[]): number {
  return rows.filter((r) => bankStatus(r) === "draft").length;
}

/** The module every selected row shares (course change needs one), else null. */
export function sharedModule(rows: readonly { moduleId: string }[]): string | null {
  const ids = new Set(rows.map((r) => r.moduleId));
  return ids.size === 1 ? [...ids][0] : null;
}

/** What a bulk action would change, so the bar can say it and disable useless buttons. */
export function bulkCounts(rows: readonly { status: "DRAFT" | "PUBLISHED" }[]): { drafts: number; published: number } {
  const drafts = rows.filter((r) => r.status === "DRAFT").length;
  return { drafts, published: rows.length - drafts };
}

// ------------------------------------------------------------
// Review queue keyboard (R3)
// ------------------------------------------------------------

export type ReviewKeyAction = "next" | "previous" | "publish" | "sendBack";

/** J / K / Enter / R, ignored while typing or with a modifier. */
export function reviewKeyAction(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; typing: boolean }): ReviewKeyAction | null {
  if (event.typing || event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key) {
    case "j":
    case "J":
      return "next";
    case "k":
    case "K":
      return "previous";
    case "Enter":
      return "publish";
    case "r":
    case "R":
      return "sendBack";
    default:
      return null;
  }
}

/** After a question leaves the queue: the one that took its place, else the one before, else none. */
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

export const REVIEW_NOTE_MAX = 2000;
