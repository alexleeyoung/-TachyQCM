// Approval code batches (admin part 9). Pure: code generation, statuses, batch list
// filters, CSV rows and print pages. The full code always goes through `formatCode`.

import type { AdminStatus } from "@/lib/admin/status";
import { pageWindow, type PageWindow, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { promoDayOf, promoEndFromDay } from "@/lib/faculty/price";
import { normalizeSearch } from "@/lib/sessions/exam-filters";
import { CODE_PATTERN, normalizeCode } from "@/lib/subscriptions/codes";

/** No look-alikes: no 0 / O, no 1 / I / L. 31 characters, 8 per code (≈ 8.5 × 10¹¹ codes). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_RANDOM_LENGTH = 8;

export const MAX_BATCH_SIZE = 1000;
export const DEFAULT_VALID_MONTHS = 6;
/** A deadline further than this is surely a typo. */
export const MAX_VALID_YEARS = 3;
export const BATCH_LABEL_MAX = 80;

/** A source of uniform integers in [0, max): `crypto.randomInt` on the server. */
export type RandomInt = (max: number) => number;

/** The 8 random characters of a code ("7K2P9XWD"); `formatCode` adds "TQ-ORA-" and the dashes. */
export function generateCode(random: RandomInt): string {
  let out = "";
  for (let i = 0; i < CODE_RANDOM_LENGTH; i++) out += CODE_ALPHABET[random(CODE_ALPHABET.length)];
  return out;
}

// ------------------------------------------------------------
// Statuses
// ------------------------------------------------------------

export type CodeStatus = "available" | "used" | "expired" | "revoked";

export const CODE_STATUS_LABELS: Record<CodeStatus, string> = {
  available: "Disponible",
  used: "Utilisé",
  expired: "Expiré",
  revoked: "Révoqué",
};

/**
 * `usedAt` decides "used" (Business Rule 2). A revoke sets `validUntil` to the revoke
 * instant (no schema change), so an unused code whose deadline is one of the batch's
 * revoke instants is "Révoqué", any other past deadline "Expiré".
 */
export function codeStatus(
  code: { usedAt: Date | string | null; validUntil: Date | string },
  now: Date,
  revokedAt: ReadonlySet<number> = new Set(),
): CodeStatus {
  if (code.usedAt) return "used";
  const until = new Date(code.validUntil).getTime();
  if (until > now.getTime()) return "available";
  return revokedAt.has(until) ? "revoked" : "expired";
}

export type BatchStatus = "running" | "exhausted" | "expired";

export const BATCH_STATUSES = ["running", "exhausted", "expired"] as const satisfies readonly BatchStatus[];

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  running: "En cours",
  exhausted: "Épuisé",
  expired: "Expiré",
};

/** Épuisé: every code used. Expiré: codes left but none can be redeemed any more. En cours otherwise. */
export function batchStatus(counts: { total: number; used: number; expired: number }): BatchStatus {
  if (counts.used >= counts.total) return "exhausted";
  if (counts.total - counts.used - counts.expired <= 0) return "expired";
  return "running";
}

export const CODE_BADGE: Record<CodeStatus, AdminStatus> = {
  available: "codeAvailable",
  used: "codeUsed",
  expired: "codeExpired",
  revoked: "codeRevoked",
};

export const BATCH_BADGE: Record<BatchStatus, AdminStatus> = {
  running: "batchRunning",
  exhausted: "batchExhausted",
  expired: "batchExpired",
};

// ------------------------------------------------------------
// Deadlines (the admin picks a last day, in Algiers time)
// ------------------------------------------------------------

/** Last day "2027-06-30" → first instant without it (same rule as the launch price). */
export const deadlineFromDay = promoEndFromDay;
/** `validUntil` → the last day the code can be redeemed ("2027-06-30"). */
export const lastDayOf = promoDayOf;

/** "30/06/2027": the last day a code can be redeemed (`validUntil` is the first instant after it). */
export function lastDayText(validUntil: string): string {
  const [y, m, d] = lastDayOf(new Date(validUntil)).split("-");
  return `${d}/${m}/${y}`;
}

/** The Algiers day of an instant, "2027-06-08". */
export function algiersDay(date: Date): string {
  return new Date(date.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Default deadline: the same day 6 months later. */
export function defaultDeadlineDay(now: Date): string {
  const later = new Date(now);
  later.setUTCMonth(later.getUTCMonth() + DEFAULT_VALID_MONTHS);
  return algiersDay(later);
}

/** Latest last day the form accepts. */
export function maxDeadlineDay(now: Date): string {
  const later = new Date(now);
  later.setUTCFullYear(later.getUTCFullYear() + MAX_VALID_YEARS);
  return algiersDay(later);
}

// ------------------------------------------------------------
// Batch labels and URLs
// ------------------------------------------------------------

/** Codes made without a label (before this part) form one batch, at this URL segment. */
export const NO_LABEL_SEGMENT = "-";
export const NO_LABEL_NAME = "Sans lot";

/** Characters a label can't hold: they would be ambiguous in the batch URL. */
export const LABEL_FORBIDDEN = /[/\\%?#]/;

/** A batch label is unique in its faculty, compared without case or accents. */
export function labelKey(label: string): string {
  return normalizeSearch(label.trim().replace(/\s+/g, " "));
}

export function batchSegment(label: string | null): string {
  return label === null ? NO_LABEL_SEGMENT : encodeURIComponent(label);
}

/** The URL segment back to a label (Next may hand it encoded or not; labels never hold "%"). */
export function labelFromSegment(segment: string): string | null {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // keep it as is
  }
  return decoded === NO_LABEL_SEGMENT ? null : decoded;
}

export function codesPath(facultySlug: string): string {
  return adminFacultyPath(facultySlug, "/codes");
}

export function batchPath(facultySlug: string, label: string | null): string {
  return adminFacultyPath(facultySlug, `/codes/${batchSegment(label)}`);
}

export function batchPrintPath(facultySlug: string, label: string | null): string {
  return `${batchPath(facultySlug, label)}/print`;
}

export function batchExportHref(facultySlug: string, label: string | null): string {
  return `/api/admin/codes/${batchSegment(label)}/export?faculty=${encodeURIComponent(facultySlug)}`;
}

/** "Rentrée 2026 – 3A Oran", then "… (2)" when taken. */
export function suggestBatchLabel(level: string, facultyName: string, now: Date, taken: readonly string[]): string {
  const base = `Rentrée ${now.getUTCFullYear()} – ${level} ${facultyName}`;
  const keys = new Set(taken.map(labelKey));
  if (!keys.has(labelKey(base))) return base;
  for (let n = 2; ; n++) {
    const next = `${base} (${n})`;
    if (!keys.has(labelKey(next))) return next;
  }
}

// ------------------------------------------------------------
// Batch list (filters, search, sort, pagination)
// ------------------------------------------------------------

export interface BatchRow {
  label: string | null;
  /** The batch's faculty years (one, except for old unlabelled codes). */
  facultyYearIds: string[];
  /** "3A", "Rés." … */
  levels: string;
  total: number;
  used: number;
  /** Unused and past their deadline (revoked included). */
  expired: number;
  /** ISO: the latest deadline of the batch. */
  validUntil: string;
  createdAt: string;
  creator: string | null;
  status: BatchStatus;
}

export const BATCH_SORTS = ["recent", "label", "used"] as const;
export type BatchSort = (typeof BATCH_SORTS)[number];

export const BATCH_SORT_LABELS: Record<BatchSort, string> = {
  recent: "Plus récents",
  label: "Nom du lot",
  used: "Les plus utilisés",
};

export type BatchFilter = "year" | "status";

export const BATCH_TABLE: TableConfig<BatchSort, BatchFilter> = {
  sorts: BATCH_SORTS,
  defaultSort: "recent",
  filters: { year: null, status: BATCH_STATUSES },
};

export interface BatchQueryResult {
  rows: BatchRow[];
  total: number;
  window: PageWindow;
  counts: { year: Record<string, number>; status: Record<BatchStatus, number> };
}

function usedShare(row: BatchRow): number {
  return row.total === 0 ? 0 : row.used / row.total;
}

const SORTERS: Record<BatchSort, (a: BatchRow, b: BatchRow) => number> = {
  recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
  label: (a, b) => (a.label ?? "").localeCompare(b.label ?? "", "fr"),
  used: (a, b) => usedShare(b) - usedShare(a) || b.used - a.used,
};

/** Search on every word of the label; OR inside a filter, AND between; each option counted under the other filters. */
export function queryBatches(all: readonly BatchRow[], state: TableState<BatchSort, BatchFilter>): BatchQueryResult {
  const words = normalizeSearch(state.q).split(/\s+/).filter(Boolean);
  const bySearch = all.filter((row) => {
    const text = normalizeSearch(row.label ?? NO_LABEL_NAME);
    return words.every((w) => text.includes(w));
  });
  const { year, status } = state.filters;
  const yearOk = (row: BatchRow) => year.length === 0 || row.facultyYearIds.some((id) => year.includes(id));
  const statusOk = (row: BatchRow) => status.length === 0 || status.includes(row.status);

  const counts: BatchQueryResult["counts"] = { year: {}, status: { running: 0, exhausted: 0, expired: 0 } };
  for (const row of bySearch) {
    if (statusOk(row)) for (const id of row.facultyYearIds) counts.year[id] = (counts.year[id] ?? 0) + 1;
    if (yearOk(row)) counts.status[row.status] += 1;
  }

  const filtered = bySearch.filter((row) => yearOk(row) && statusOk(row)).sort(SORTERS[state.sort]);
  const window = pageWindow(filtered.length, state.page, state.size);
  return { rows: filtered.slice(window.skip, window.skip + window.take), total: filtered.length, window, counts };
}

export function batchTotals(rows: readonly BatchRow[]): { total: number; used: number; expired: number } {
  return rows.reduce((acc, r) => ({ total: acc.total + r.total, used: acc.used + r.used, expired: acc.expired + r.expired }), {
    total: 0,
    used: 0,
    expired: 0,
  });
}

// ------------------------------------------------------------
// Export and print
// ------------------------------------------------------------

export interface ExportCode {
  code: string;
  /** "3A · Oran" */
  yearLabel: string;
  validUntil: string;
  status: CodeStatus;
}

export const CSV_HEADER = ["Code", "Année", "Valable jusqu'au", "Statut", "Lien"] as const;

/** One row per code, for spreadsheets and WhatsApp sellers. Dates as dd/mm/yyyy (last valid day). */
export function codesToTable(codes: readonly ExportCode[], link: string): string[][] {
  return [
    [...CSV_HEADER],
    ...codes.map((c) => [c.code, c.yearLabel, lastDayText(c.validUntil), CODE_STATUS_LABELS[c.status], link]),
  ];
}

/** "codes-rentree-2026-3a-oran" */
export function codesFileName(label: string | null): string {
  const slug = (label ?? NO_LABEL_NAME)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `codes-${slug || "lot"}`;
}

export const CARDS_PER_PAGE = 10;

/** Cards in A4 pages of 10 (2 columns × 5 rows), so no card is cut across pages. */
export function printPages<T>(items: readonly T[], perPage: number = CARDS_PER_PAGE): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage));
  return pages;
}

/** "tachyqcm.com/oran" from the site's base URL. */
export function displayHost(base: string, facultySlug: string): string {
  return `${base.replace(/^https?:\/\//, "").replace(/\/$/, "")}/${facultySlug}`;
}

// ------------------------------------------------------------
// Code search
// ------------------------------------------------------------

export type CodeQuery = { ok: true; code: string; format: "new" | "old"; facultyCode: string | null } | { ok: false };

/**
 * A typed code, normalized like the redeem input. New format: its middle part names the
 * faculty ("TQ-ORA-…" → ORA); old format: no faculty (searched everywhere).
 */
export function parseCodeQuery(raw: string): CodeQuery {
  const code = normalizeCode(raw.slice(0, 40));
  if (!CODE_PATTERN.test(code)) return { ok: false };
  const parts = code.split("-");
  return parts.length === 4 ? { ok: true, code, format: "new", facultyCode: parts[1] } : { ok: true, code, format: "old", facultyCode: null };
}
