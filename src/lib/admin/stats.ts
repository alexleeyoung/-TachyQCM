// Admin dashboard numbers (admin part 14): periods, changes, series and coverage. Pure:
// shared by the service, the pages, the tests and the check script.

import { algiersDay } from "@/lib/admin/codes";
import { buildCoverage, pickCoverageKind } from "@/lib/admin/exams";
import { algiersMonth, monthRange, shiftMonth } from "@/lib/admin/payments";
import { algiersDayStart } from "@/lib/admin/question-bank";
import { formatPrice } from "@/lib/format";
import type { ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";
import type { FacultyBreakdownRow, Kpi, SeriesPoint, StatRange } from "@/types/admin-stats";

export const STAT_RANGES = ["30d", "12m"] as const satisfies readonly StatRange[];

export const STAT_RANGE_LABELS: Record<StatRange, string> = { "30d": "30 j", "12m": "12 mois" };

/** What the period covers, for the KPI labels: "30 j" / "12 mois". */
export const STAT_RANGE_TEXT: Record<StatRange, string> = { "30d": "30 derniers jours", "12m": "12 derniers mois" };

/** `?range=`: 30 days by default. */
export function statRangeFromParams(raw: string | string[] | undefined): StatRange {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "12m" ? "12m" : "30d";
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days shown by the activity chart, months by the revenue chart, days of "Étudiants actifs". */
export const ACTIVITY_DAYS = 30;
export const REVENUE_MONTHS = 12;
export const ACTIVE_STUDENT_DAYS = 7;
/** Expirations looked at ahead of now. */
export const EXPIRATION_DAYS = 30;

export interface Window {
  start: Date;
  end: Date;
}

/** The day `delta` days away from an Algiers day ("2026-03-01", -1 → "2026-02-28"). */
export function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * The current period (whole Algiers days or months, up to now) and the period of the
 * same length just before it. 30 j: today and the 29 days before; 12 mois: this month
 * and the 11 before.
 */
export function statWindows(range: StatRange, now: Date): { current: Window; previous: Window } {
  if (range === "30d") {
    const first = shiftDay(algiersDay(now), -(ACTIVITY_DAYS - 1));
    const start = algiersDayStart(first);
    return { current: { start, end: now }, previous: { start: algiersDayStart(shiftDay(first, -ACTIVITY_DAYS)), end: start } };
  }
  const first = shiftMonth(algiersMonth(now), -(REVENUE_MONTHS - 1));
  const start = monthRange(first).start;
  return { current: { start, end: now }, previous: { start: monthRange(shiftMonth(first, -REVENUE_MONTHS)).start, end: start } };
}

/** "Étudiants actifs": the last 7 days (rolling) and the 7 days before. */
export function activeStudentWindows(now: Date): { current: Window; previous: Window } {
  const start = new Date(now.getTime() - ACTIVE_STUDENT_DAYS * DAY_MS);
  return { current: { start, end: now }, previous: { start: new Date(start.getTime() - ACTIVE_STUDENT_DAYS * DAY_MS), end: start } };
}

/** The last `count` Algiers days, oldest first. */
export function lastDays(now: Date, count: number): string[] {
  const today = algiersDay(now);
  return Array.from({ length: count }, (_, i) => shiftDay(today, i - (count - 1)));
}

/** The last `count` Algiers months, oldest first. */
export function lastMonths(now: Date, count: number): string[] {
  const month = algiersMonth(now);
  return Array.from({ length: count }, (_, i) => shiftMonth(month, i - (count - 1)));
}

/** One point per key, in the keys' order; a key without a row is 0. */
export function fillSeries(keys: readonly string[], rows: readonly { key: string; value: number }[]): SeriesPoint[] {
  const byKey = new Map<string, number>();
  for (const r of rows) byKey.set(r.key, (byKey.get(r.key) ?? 0) + r.value);
  return keys.map((key) => ({ key, value: byKey.get(key) ?? 0 }));
}

// ------------------------------------------------------------
// Change vs the previous period
// ------------------------------------------------------------

export type ChangeDirection = "up" | "down" | "flat";

export interface Change {
  direction: ChangeDirection;
  /** "+8 %", "−12 %", "=", or "nouveau" when the previous period was 0. */
  text: string;
}

/** Null when both periods are 0 (nothing to compare). */
export function kpiChange(kpi: Kpi): Change | null {
  const { current, previous } = kpi;
  if (previous === 0) return current === 0 ? null : { direction: "up", text: "nouveau" };
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { direction: current === previous ? "flat" : current > previous ? "up" : "down", text: "=" };
  return { direction: percent > 0 ? "up" : "down", text: `${percent > 0 ? "+" : "−"}${Math.abs(percent)} %` };
}

// ------------------------------------------------------------
// Labels
// ------------------------------------------------------------

const DAY_LABEL = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const MONTH_SHORT = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "9 déc." */
export function dayLabel(day: string): string {
  return DAY_LABEL.format(new Date(`${day}T12:00:00Z`));
}

const DAY_LONG = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "mardi 9 décembre" */
export function dayLongLabel(day: string): string {
  return DAY_LONG.format(new Date(`${day}T12:00:00Z`));
}

/** "déc." (axis), "décembre 2026" (tooltip, table). */
export function monthShortLabel(month: string): string {
  return MONTH_SHORT.format(new Date(`${month}-15T12:00:00Z`));
}

export function monthLongLabel(month: string): string {
  return MONTH_LONG.format(new Date(`${month}-15T12:00:00Z`));
}

const COMPACT = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const FULL = new Intl.NumberFormat("fr-FR");

export type StatUnit = "price" | "count" | "percent";

/** "184 500 DA", "1 290" or "78 %". */
export function formatStat(unit: StatUnit): (value: number) => string {
  if (unit === "percent") return (value) => `${FULL.format(value)} %`;
  return unit === "price" ? formatPrice : (value) => FULL.format(value);
}

/** Axis ticks: in full under 10 000, compact from there ("12 k"). */
export function axisNumber(value: number, max: number): string {
  return max >= 10_000 ? COMPACT.format(value) : FULL.format(value);
}

/** A clean upper bound for an axis starting at 0 (1, 2, 2.5 or 5 × 10ⁿ), never below 1. */
export function niceMax(value: number): number {
  if (value <= 1) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * magnitude >= value) return step * magnitude;
  return 10 * magnitude;
}

/** Share in whole percent; 0 when the total is 0. */
export function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100);
}

// ------------------------------------------------------------
// Per-faculty table
// ------------------------------------------------------------

const LAUNCH_END = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Algiers" });

/** "Prix de lancement jusqu'au 31 janvier 2027": `promoEndsAt` is the first instant after the last day. */
export function launchPriceNote(promoEndsAt: string): string {
  return `Prix de lancement jusqu'au ${LAUNCH_END.format(new Date(new Date(promoEndsAt).getTime() - 1))}`;
}

/** Biggest revenue first, then most subscribers, then the faculty order the rows came in. */
export function sortBreakdown(rows: readonly FacultyBreakdownRow[]): FacultyBreakdownRow[] {
  return rows
    .map((row, order) => ({ row, order }))
    .sort((a, b) => b.row.revenue - a.row.revenue || b.row.activeSubscribers - a.row.activeSubscribers || a.order - b.order)
    .map(({ row }) => row);
}

// ------------------------------------------------------------
// Content coverage (N9): exams typed vs the years × periods grid of each module
// ------------------------------------------------------------

export interface CoverageExamRow {
  id: string;
  moduleId: string;
  kind: SourceKind;
  examYear: number;
  period: ExamPeriod;
  published: number;
  drafts: number;
}

/**
 * Filled cells over all cells of the Part 4 coverage grid, summed over the modules
 * (each module on its main exam kind). A module without any exam counts as an empty grid.
 */
export function coverageOf(moduleIds: readonly string[], exams: readonly CoverageExamRow[], now: Date): { filled: number; total: number } {
  let filled = 0;
  let total = 0;
  for (const moduleId of moduleIds) {
    const own = exams.filter((e) => e.moduleId === moduleId);
    const grid = buildCoverage(own, pickCoverageKind(own), now);
    for (const row of grid.rows) {
      total += row.cells.length;
      filled += row.cells.filter((c) => c.exam !== null).length;
    }
  }
  return { filled, total };
}
