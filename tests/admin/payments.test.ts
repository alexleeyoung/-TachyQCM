import { describe, expect, it } from "vitest";

import {
  algiersMonth,
  changeText,
  historyStateFromParams,
  monthLabel,
  monthRange,
  parseMonth,
  paymentKeyAction,
  paymentTabOf,
  shapeRevenue,
  shiftMonth,
  type RevenueRow,
} from "@/lib/admin/payments";

const key = (k: string, extra: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; typing: boolean }> = {}) =>
  paymentKeyAction({ key: k, ctrlKey: false, metaKey: false, altKey: false, typing: false, ...extra });

describe("queue shortcuts", () => {
  it("maps J / K / A / R in either case", () => {
    expect(key("j")).toBe("next");
    expect(key("K")).toBe("previous");
    expect(key("a")).toBe("approve");
    expect(key("R")).toBe("reject");
    expect(key("x")).toBeNull();
  });

  it("ignores typing and modifiers (Ctrl + A selects text, Ctrl + R reloads)", () => {
    expect(key("a", { typing: true })).toBeNull();
    expect(key("a", { ctrlKey: true })).toBeNull();
    expect(key("r", { metaKey: true })).toBeNull();
    expect(key("j", { altKey: true })).toBeNull();
  });
});

describe("months in Algiers time", () => {
  it("an instant late on the last UTC day of a month is already the next month in Algiers", () => {
    expect(algiersMonth(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12");
    expect(algiersMonth(new Date("2026-11-30T22:59:59Z"))).toBe("2026-11");
  });

  it("shifts across years", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });

  it("gives [start, end) at Algiers midnight", () => {
    const { start, end } = monthRange("2026-12");
    expect(start.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });

  it("parses ?month= and never goes past the current month", () => {
    const now = new Date("2026-12-08T10:00:00Z");
    expect(parseMonth("2026-10", now)).toBe("2026-10");
    expect(parseMonth("2027-01", now)).toBe("2026-12");
    expect(parseMonth("2026-13", now)).toBe("2026-12");
    expect(parseMonth(undefined, now)).toBe("2026-12");
  });

  it("labels in French", () => {
    expect(monthLabel("2026-12")).toBe("décembre 2026");
  });
});

describe("history URL state", () => {
  it("keeps known values and valid days only", () => {
    const state = historyStateFromParams({ status: "approved,bogus", level: "y1", from: "2026-12-01", to: "2026-02-30", sort: "amount", tab: "history" });
    expect(state.filters.status).toEqual(["approved"]);
    expect(state.filters.level).toEqual(["y1"]);
    expect(state.from).toBe("2026-12-01");
    expect(state.to).toBeNull();
    expect(state.sort).toBe("amount");
  });

  it("tab defaults to the queue", () => {
    expect(paymentTabOf("history")).toBe("history");
    expect(paymentTabOf("nope")).toBe("queue");
    expect(paymentTabOf(undefined)).toBe("queue");
  });
});

describe("revenue", () => {
  const faculties = [
    { id: "alg", name: "Alger", color: "red", isActive: true },
    { id: "ora", name: "Oran", color: "teal", isActive: true },
    { id: "cst", name: "Constantine", color: "violet", isActive: false },
  ];
  const levels = [
    { id: "3a", label: "3A" },
    { id: "res", label: "Résidanat" },
  ];
  const rows: RevenueRow[] = [
    { facultyId: "alg", studyYearId: "3a", amount: 3000, count: 1, previousAmount: 6000, previousCount: 2 },
    { facultyId: "ora", studyYearId: "3a", amount: 2500, count: 1, previousAmount: 0, previousCount: 0 },
    { facultyId: "ora", studyYearId: "res", amount: 7000, count: 1, previousAmount: 3500, previousCount: 1 },
  ];

  it("sums everything, faculties biggest first, faculties without receipts left out", () => {
    const r = shapeRevenue("2026-12", rows, faculties, levels, null);
    expect(r.current).toEqual({ amount: 12500, count: 3 });
    expect(r.previous).toEqual({ amount: 9500, count: 3 });
    expect(r.faculties.map((f) => [f.id, f.amount, f.previousAmount])).toEqual([
      ["ora", 9500, 3500],
      ["alg", 3000, 6000],
    ]);
    expect(r.levels).toBeNull();
  });

  it("one faculty: its totals and its levels in level order", () => {
    const r = shapeRevenue("2026-12", rows, faculties, levels, "ora");
    expect(r.current).toEqual({ amount: 9500, count: 2 });
    expect(r.previous).toEqual({ amount: 3500, count: 1 });
    expect(r.levels?.map((l) => [l.label, l.amount])).toEqual([
      ["3A", 2500],
      ["Résidanat", 7000],
    ]);
  });

  it("compares months", () => {
    expect(changeText(12500, 10000)).toBe("+25 %");
    expect(changeText(6000, 10000)).toBe("−40 %");
    expect(changeText(10000, 10000)).toBe("=");
    expect(changeText(500, 0)).toBeNull();
  });
});
