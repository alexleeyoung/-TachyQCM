// Payments page (admin part 10): queue keys, history URL state, months in Algiers time.
// Pure: shared by the page, the services, the tests and the check script.

import { algiersDayStart, validDay } from "@/lib/admin/question-bank";
import { tableStateFromParams, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { first, type Params } from "@/lib/sessions/url";
import type { RevenueSummary } from "@/types/admin-payments";

// ------------------------------------------------------------
// Tabs
// ------------------------------------------------------------

export const PAYMENT_TABS = ["queue", "history"] as const;
export type PaymentTab = (typeof PAYMENT_TABS)[number];

export function paymentTabOf(raw: string | undefined): PaymentTab {
  return raw === "history" ? "history" : "queue";
}

// ------------------------------------------------------------
// Queue keyboard: J / K next / previous, A approve, R reject
// ------------------------------------------------------------

export type PaymentKeyAction = "next" | "previous" | "approve" | "reject";

/** The shortcut of a key press; null while typing, with a modifier, or for another key. */
export function paymentKeyAction(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; typing: boolean }): PaymentKeyAction | null {
  if (event.typing || event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key.toLowerCase()) {
    case "j":
      return "next";
    case "k":
      return "previous";
    case "a":
      return "approve";
    case "r":
      return "reject";
    default:
      return null;
  }
}

// ------------------------------------------------------------
// History: URL state
// ------------------------------------------------------------

export const HISTORY_SORTS = ["recent", "oldest", "amount"] as const;
export type HistorySort = (typeof HISTORY_SORTS)[number];

export const HISTORY_SORT_LABELS: Record<HistorySort, string> = {
  recent: "Plus récents",
  oldest: "Plus anciens",
  amount: "Montant le plus élevé",
};

export const HISTORY_STATUSES = ["approved", "rejected"] as const;
export type HistoryStatus = (typeof HISTORY_STATUSES)[number];

export const HISTORY_STATUS_LABELS: Record<HistoryStatus, string> = { approved: "Approuvé", rejected: "Refusé" };

type HistoryFilter = "level" | "status" | "reviewer";

export const HISTORY_TABLE: TableConfig<HistorySort, HistoryFilter> = {
  sorts: HISTORY_SORTS,
  defaultSort: "recent",
  // Levels and reviewers are ids, checked against the real rows by the service
  filters: { level: null, status: HISTORY_STATUSES, reviewer: null },
};

/** Review date range (Algiers days, both ends included). */
export const HISTORY_DATE_KEYS = ["from", "to"] as const;

export interface HistoryState extends TableState<HistorySort, HistoryFilter> {
  from: string | null;
  to: string | null;
}

export function historyStateFromParams(params: Params): HistoryState {
  return { ...tableStateFromParams(params, HISTORY_TABLE), from: validDay(first(params.from)), to: validDay(first(params.to)) };
}

/** How a payment came in. Only receipts today; Chargily payments will join the history. */
export const PAYMENT_METHOD_LABELS = { RECEIPT: "Reçu", CODE: "Code", PAYMENT: "En ligne" } as const;

// ------------------------------------------------------------
// Months in Algiers time ("2026-12")
// ------------------------------------------------------------

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ALGIERS_OFFSET_MS = 60 * 60 * 1000;

/** The Algiers month of an instant. */
export function algiersMonth(date: Date): string {
  return new Date(date.getTime() + ALGIERS_OFFSET_MS).toISOString().slice(0, 7);
}

/** The month `delta` months away ("2026-01", -1 → "2025-12"). */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

/** `[start, end)` of an Algiers month. */
export function monthRange(month: string): { start: Date; end: Date } {
  return { start: algiersDayStart(`${month}-01`), end: algiersDayStart(`${shiftMonth(month, 1)}-01`) };
}

/** `?month=`: a valid month up to the current one, else the current one. */
export function parseMonth(raw: string | undefined, now: Date): string {
  const current = algiersMonth(now);
  if (!raw || !MONTH.test(raw)) return current;
  return raw > current ? current : raw;
}

const MONTH_FORMAT = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "décembre 2026" */
export function monthLabel(month: string): string {
  return MONTH_FORMAT.format(new Date(`${month}-15T12:00:00Z`));
}

// ------------------------------------------------------------
// Revenue
// ------------------------------------------------------------

/** One group of approved receipts: a faculty year, this month and the month before. */
export interface RevenueRow {
  facultyId: string;
  studyYearId: string;
  amount: number;
  count: number;
  previousAmount: number;
  previousCount: number;
}

interface RevenueFaculty {
  id: string;
  name: string;
  color: string;
  isActive: boolean;
}

/**
 * Totals, per faculty (biggest first, then the faculty order) and per level of the selected
 * faculty (level order). Faculties and levels without any receipt in either month are left out.
 */
export function shapeRevenue(
  month: string,
  rows: readonly RevenueRow[],
  faculties: readonly RevenueFaculty[],
  levels: readonly { id: string; label: string }[],
  facultyId: string | null,
): RevenueSummary {
  const scoped = facultyId ? rows.filter((r) => r.facultyId === facultyId) : rows;
  const sum = (list: readonly RevenueRow[]) => ({
    amount: list.reduce((s, r) => s + r.amount, 0),
    count: list.reduce((s, r) => s + r.count, 0),
    previousAmount: list.reduce((s, r) => s + r.previousAmount, 0),
    previousCount: list.reduce((s, r) => s + r.previousCount, 0),
  });
  const total = sum(scoped);
  const present = (t: ReturnType<typeof sum>) => t.count > 0 || t.previousCount > 0;

  const byFaculty = faculties
    .map((f, order) => ({ f, order, t: sum(rows.filter((r) => r.facultyId === f.id)) }))
    .filter(({ t }) => present(t))
    .sort((a, b) => b.t.amount - a.t.amount || a.order - b.order)
    .map(({ f, t }) => ({ ...f, amount: t.amount, count: t.count, previousAmount: t.previousAmount }));

  const byLevel = facultyId
    ? levels
        .map((l) => ({ l, t: sum(scoped.filter((r) => r.studyYearId === l.id)) }))
        .filter(({ t }) => present(t))
        .map(({ l, t }) => ({ ...l, amount: t.amount, count: t.count, previousAmount: t.previousAmount }))
    : null;

  return {
    month,
    current: { amount: total.amount, count: total.count },
    previous: { amount: total.previousAmount, count: total.previousCount },
    faculties: byFaculty,
    levels: byLevel,
  };
}

/** "+12 %", "−40 %"; null when there is nothing to compare with. */
export function changeText(current: number, previous: number): string | null {
  if (previous === 0) return null;
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return "=";
  return `${change > 0 ? "+" : "−"}${Math.abs(change)} %`;
}
