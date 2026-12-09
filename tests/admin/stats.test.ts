import { describe, expect, it } from "vitest";

import {
  activeStudentWindows,
  axisNumber,
  coverageOf,
  fillSeries,
  kpiChange,
  lastDays,
  lastMonths,
  launchPriceNote,
  niceMax,
  percent,
  shiftDay,
  sortBreakdown,
  statRangeFromParams,
  statWindows,
  type CoverageExamRow,
} from "@/lib/admin/stats";
import type { FacultyBreakdownRow } from "@/types/admin-stats";

// 9 Dec 2026, 23:30 UTC = 10 Dec 00:30 in Algiers (UTC+1)
const LATE = new Date("2026-12-09T23:30:00Z");
const NOON = new Date("2026-12-09T12:00:00Z");

describe("periods", () => {
  it("reads ?range=, 30 days by default", () => {
    expect(statRangeFromParams(undefined)).toBe("30d");
    expect(statRangeFromParams("12m")).toBe("12m");
    expect(statRangeFromParams(["12m"])).toBe("12m");
    expect(statRangeFromParams("7d")).toBe("30d");
  });

  it("30 j starts at the Algiers midnight 29 days before today", () => {
    const { current, previous } = statWindows("30d", LATE);
    // Algiers today = 10 Dec → first day 11 Nov, 00:00 Algiers = 10 Nov 23:00 UTC
    expect(current.start.toISOString()).toBe("2026-11-10T23:00:00.000Z");
    expect(current.end).toBe(LATE);
    expect(previous.end).toEqual(current.start);
    expect(previous.start.toISOString()).toBe("2026-10-11T23:00:00.000Z");
  });

  it("12 mois starts on the first of the month 11 months back (Algiers)", () => {
    const { current, previous } = statWindows("12m", NOON);
    expect(current.start.toISOString()).toBe("2025-12-31T23:00:00.000Z");
    expect(previous.start.toISOString()).toBe("2024-12-31T23:00:00.000Z");
    expect(previous.end).toEqual(current.start);
  });

  it("active students: two rolling weeks", () => {
    const { current, previous } = activeStudentWindows(NOON);
    expect(current.start.toISOString()).toBe("2026-12-02T12:00:00.000Z");
    expect(previous.start.toISOString()).toBe("2026-11-25T12:00:00.000Z");
  });

  it("shifts days across months and years", () => {
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("series", () => {
  it("lists the last days and months in Algiers time, oldest first", () => {
    expect(lastDays(LATE, 3)).toEqual(["2026-12-08", "2026-12-09", "2026-12-10"]);
    expect(lastMonths(NOON, 3)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(lastMonths(new Date("2026-02-10T12:00:00Z"), 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("fills missing keys with 0 and ignores keys outside the range", () => {
    expect(fillSeries(["a", "b", "c"], [{ key: "c", value: 4 }, { key: "a", value: 1 }, { key: "z", value: 9 }])).toEqual([
      { key: "a", value: 1 },
      { key: "b", value: 0 },
      { key: "c", value: 4 },
    ]);
  });
});

describe("change vs the previous period", () => {
  it("rounds the percentage and gives the direction", () => {
    expect(kpiChange({ current: 108, previous: 100 })).toEqual({ direction: "up", text: "+8 %" });
    expect(kpiChange({ current: 88, previous: 100 })).toEqual({ direction: "down", text: "−12 %" });
    expect(kpiChange({ current: 100, previous: 100 })).toEqual({ direction: "flat", text: "=" });
    expect(kpiChange({ current: 1001, previous: 1000 })).toEqual({ direction: "up", text: "=" });
  });

  it("says nouveau from 0, nothing when both are 0", () => {
    expect(kpiChange({ current: 5, previous: 0 })).toEqual({ direction: "up", text: "nouveau" });
    expect(kpiChange({ current: 0, previous: 0 })).toBeNull();
  });
});

describe("axes and labels", () => {
  it("rounds the axis top to a clean number", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(184_500)).toBe(200_000);
    expect(niceMax(21)).toBe(25);
  });

  it("writes ticks in full under 10 000, compact above", () => {
    expect(axisNumber(5000, 5000)).toBe("5 000");
    expect(axisNumber(100_000, 200_000)).toMatch(/^100\s?k$/);
  });

  it("percent of 0 is 0", () => {
    expect(percent(3, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33);
  });

  it("names the last day of a launch price", () => {
    // Launch price ends at the first instant of 1 Feb in Algiers: last day 31 January
    expect(launchPriceNote("2027-01-31T23:00:00.000Z")).toBe("Prix de lancement jusqu'au 31 janvier 2027");
  });
});

describe("per-faculty table", () => {
  const row = (id: string, revenue: number, activeSubscribers: number): FacultyBreakdownRow => ({
    id,
    slug: id,
    name: id,
    color: "red",
    isActive: true,
    openLevels: 1,
    activeSubscribers,
    revenue,
    answers: 0,
    interested: null,
    launchPriceEndsAt: null,
  });

  it("sorts by revenue, then subscribers, then the faculty order", () => {
    const sorted = sortBreakdown([row("a", 0, 1), row("b", 500, 0), row("c", 0, 4), row("d", 0, 1)]);
    expect(sorted.map((r) => r.id)).toEqual(["b", "c", "a", "d"]);
  });
});

describe("coverage", () => {
  const exam = (moduleId: string, examYear: number, period: CoverageExamRow["period"]): CoverageExamRow => ({
    id: `${moduleId}-${examYear}-${period}`,
    moduleId,
    kind: "EXTERNAT",
    examYear,
    period,
    published: 1,
    drafts: 0,
  });

  it("counts filled cells of every module's grid, an empty module as an empty grid", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    // m1: 2022–2026 (5 rows) × 5 base periods = 25 cells, 3 filled; m2: no exam, 25 empty cells
    const result = coverageOf(["m1", "m2"], [exam("m1", 2026, "P1"), exam("m1", 2025, "P2"), exam("m1", 2024, "RATTRAPAGE")], now);
    expect(result).toEqual({ filled: 3, total: 50 });
  });

  it("adds a P4 column to that module only when it uses one", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    expect(coverageOf(["m1"], [exam("m1", 2026, "P4")], now)).toEqual({ filled: 1, total: 30 });
  });
});
