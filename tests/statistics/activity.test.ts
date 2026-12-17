import { describe, expect, it } from "vitest";

import {
  ACTIVITY_WINDOW_DAYS,
  activityDayLabel,
  activityFirstDay,
  activityValueText,
  formatSeconds,
  shapeActivity,
  weekStart,
  type ActivityRow,
} from "@/lib/statistics";
import { algiersDay, longestStreak } from "@/lib/streak";

// Thursday 17 December 2026, 11:00 in Algiers
const NOW = new Date("2026-12-17T10:00:00Z");
const STREAK = { current: 2, record: 5 };

function row(day: string, answered: number, correct: number, timeSum = 0, timeCount = 0): ActivityRow {
  return { day, answered, correct, timeSum, timeCount };
}

describe("shapeActivity", () => {
  it("fills the 30 days with zeros, oldest first, today last", () => {
    const a = shapeActivity([row("2026-12-17", 4, 3)], NOW, STREAK);
    expect(a.days).toHaveLength(ACTIVITY_WINDOW_DAYS);
    expect(a.days[0]).toEqual({ day: "2026-11-18", answered: 0, correct: 0, rate: null });
    expect(a.days.at(-1)).toEqual({ day: "2026-12-17", answered: 4, correct: 3, rate: 75 });
    expect(a.answered).toBe(4);
  });

  it("counts the Monday-based week only", () => {
    const rows = [row("2026-12-13", 10, 5), row("2026-12-14", 3, 3), row("2026-12-16", 7, 1)];
    const a = shapeActivity(rows, NOW, STREAK);
    expect(a.week).toEqual({ activeDays: 2, answered: 10 });
    expect(a.answered).toBe(20);
  });

  it("averages the recorded time and gives null without any", () => {
    expect(shapeActivity([row("2026-12-16", 5, 5, 300, 5), row("2026-12-17", 3, 1, 60, 1)], NOW, STREAK).averageSeconds).toBe(60);
    expect(shapeActivity([row("2026-12-16", 5, 5)], NOW, STREAK).averageSeconds).toBeNull();
  });

  it("ignores rows before the window and keeps the record at least the streak", () => {
    const a = shapeActivity([row("2026-11-17", 9, 9, 90, 9)], NOW, { current: 8, record: 5 });
    expect(a.answered).toBe(0);
    expect(a.averageSeconds).toBeNull();
    expect(a.record).toBe(8);
  });
});

describe("Algiers days", () => {
  it("counts 23:30 UTC on the next Algiers day", () => {
    expect(algiersDay(new Date("2026-12-15T23:30:00Z"))).toBe("2026-12-16");
    expect(activityFirstDay(new Date("2026-12-16T23:30:00Z"))).toBe("2026-11-18");
  });

  it("starts the week on Monday", () => {
    expect(weekStart("2026-12-17")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekStart("2026-12-01")).toBe("2026-11-30");
  });
});

describe("longestStreak", () => {
  it("finds the longest run across gaps and months", () => {
    expect(longestStreak(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-05", "2026-12-06"])).toBe(3);
    expect(longestStreak(["2026-12-06", "2026-12-05", "2026-12-05"])).toBe(2);
  });

  it("handles a single day and no day", () => {
    expect(longestStreak(["2026-12-10"])).toBe(1);
    expect(longestStreak([])).toBe(0);
  });
});

describe("labels", () => {
  it("formats the tooltip and the average time", () => {
    expect(activityDayLabel("2026-12-14")).toBe("Lun. 14 déc.");
    expect(activityValueText({ day: "2026-12-14", answered: 42, correct: 30, rate: 71 })).toBe("42 réponses · 71 %");
    expect(activityValueText({ day: "2026-12-14", answered: 1, correct: 0, rate: 0 })).toBe("1 réponse · 0 %");
    expect(activityValueText({ day: "2026-12-14", answered: 0, correct: 0, rate: null })).toBe("Aucune réponse");
    expect(formatSeconds(48)).toBe("48 s");
    expect(formatSeconds(60)).toBe("1 min");
    expect(formatSeconds(72)).toBe("1 min 12 s");
  });
});
