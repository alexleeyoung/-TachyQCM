import { describe, expect, it } from "vitest";

import {
  timeLeft,
  timeLeftText,
  trialDays,
  trialEndText,
  trialState,
  trialWindow,
  type TrialPeriod,
  type TrialStateInput,
} from "@/lib/subscriptions/trial";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = new Date("2026-12-17T12:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

const trial = (start: number, end: number): TrialPeriod => ({
  id: "t1",
  facultyYearId: "fy-3a",
  source: "TRIAL",
  startsAt: at(start),
  expiresAt: at(end),
});
const paid = (start: number, end: number): TrialPeriod => ({
  id: "p1",
  facultyYearId: "fy-4a",
  source: "CODE",
  startsAt: at(start),
  expiresAt: at(end),
});

const base: TrialStateInput = { role: "USER", emailVerified: true, days: 3, subscriptions: [], now };
const state = (over: Partial<TrialStateInput>) => trialState({ ...base, ...over });

describe("trialDays", () => {
  it.each([
    [undefined, 0],
    ["", 0],
    ["0", 0],
    ["3", 3],
    [" 7 ", 7],
    ["30", 30],
    ["31", 0],
    ["abc", 0],
    ["2.5", 0],
    ["-1", 0],
  ])("FREE_TRIAL_DAYS=%s → %i", (value, days) => {
    expect(trialDays({ FREE_TRIAL_DAYS: value })).toBe(days);
  });
});

describe("trialState", () => {
  it("is off when the feature is off, for staff and for an unconfirmed email", () => {
    expect(state({ days: 0 })).toEqual({ kind: "off" });
    expect(state({ role: "ADMIN" })).toEqual({ kind: "off" });
    expect(state({ role: "SUB_ADMIN" })).toEqual({ kind: "off" });
    expect(state({ emailVerified: false })).toEqual({ kind: "off" });
  });

  it("is eligible without any subscription", () => {
    expect(state({})).toEqual({ kind: "eligible" });
  });

  it("is none for a student who paid without a trial", () => {
    expect(state({ subscriptions: [paid(-10 * DAY, 300 * DAY)] })).toEqual({ kind: "none" });
    expect(state({ subscriptions: [paid(-400 * DAY, -35 * DAY)] })).toEqual({ kind: "none" });
  });

  it("is running while the trial covers now", () => {
    expect(state({ subscriptions: [trial(-HOUR, 71 * HOUR)] })).toEqual({
      kind: "running",
      subscriptionId: "t1",
      facultyYearId: "fy-3a",
      expiresAt: at(71 * HOUR),
    });
  });

  it("is none when another level was bought during the trial", () => {
    expect(state({ subscriptions: [trial(-HOUR, 71 * HOUR), paid(-10 * 60_000, 365 * DAY)] })).toEqual({ kind: "none" });
  });

  it("is ended for 7 days after the end, then none", () => {
    expect(state({ subscriptions: [trial(-5 * DAY, -2 * DAY)] })).toEqual({
      kind: "ended",
      subscriptionId: "t1",
      facultyYearId: "fy-3a",
      expiredAt: at(-2 * DAY),
    });
    expect(state({ subscriptions: [trial(-11 * DAY, -8 * DAY)] })).toEqual({ kind: "none" });
  });

  it("is none once a paid period started after the trial", () => {
    // Renewal of the same year: starts at the trial's end
    expect(state({ subscriptions: [trial(-5 * DAY, -2 * DAY), paid(-2 * DAY, 363 * DAY)] })).toEqual({ kind: "none" });
  });
});

describe("trialWindow", () => {
  it("lasts exactly days × 24 h from the click", () => {
    const w = trialWindow(now, 3);
    expect(w.startsAt).toEqual(now);
    expect(w.expiresAt.getTime() - now.getTime()).toBe(72 * HOUR);
  });
});

describe("timeLeft / timeLeftText", () => {
  it.each([
    [72 * HOUR, "3 jours", false],
    [53 * HOUR, "2 jours et 5 heures", false],
    [25 * HOUR, "1 jour et 1 heure", false],
    [24 * HOUR - 60_000, "23 h 59 min", true],
    [5 * HOUR, "5 h", true],
    [60_000, "1 min", true],
    [30_000, "moins d'une minute", true],
    [-HOUR, "moins d'une minute", true],
  ])("%i ms → %s", (ms, text, lastDay) => {
    const left = timeLeft(at(ms), now);
    expect(timeLeftText(left)).toBe(text);
    expect(left.lastDay).toBe(lastDay);
  });

  it("is never negative", () => {
    expect(timeLeft(at(-DAY), now)).toEqual({ days: 0, hours: 0, minutes: 0, lastDay: true });
  });
});

describe("trialEndText", () => {
  it("shows the end in Algiers time", () => {
    expect(trialEndText(new Date("2026-12-18T13:05:00Z"))).toBe("jusqu'au vendredi 18 déc. à 14:05");
  });

  it("moves to the next Algiers day after 23:00 UTC", () => {
    expect(trialEndText(new Date("2026-12-17T23:30:00Z"))).toBe("jusqu'au vendredi 18 déc. à 00:30");
  });
});
