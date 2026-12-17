import { describe, expect, it } from "vitest";

import { shortTimeLeft, timeLeft, trialBadgeText, trialUsedPercent } from "@/lib/subscriptions/trial";
import {
  activateTrialHref,
  clearTrialPopupKeys,
  isPopupExcludedPath,
  popupFor,
  popupSeenKey,
  runningSeenKey,
  shouldShowPopup,
  trialOpensYear,
} from "@/lib/subscriptions/trial-popup";
import type { TrialPeriodView, TrialView } from "@/types/trial";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = new Date("2026-12-17T12:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

const period: TrialPeriodView = {
  subscriptionId: "t1",
  facultyYearId: "fy-3a",
  levelLabel: "3ème année · Alger",
  levelShortLabel: "3A Alger",
  levelName: "3ème année",
  levelSlug: "3a",
  unlocksAllYears: false,
  facultyName: "Alger",
  facultySlug: "alger",
  startsAt: at(-DAY).toISOString(),
  expiresAt: at(2 * DAY).toISOString(),
};
const offer = { facultyYearId: "fy-3a", name: "3ème année", slug: "3a", unlocksAllYears: false, openElsewhere: true };
const welcome: TrialView = { kind: "welcome", days: 3, offers: [offer] };
const running: TrialView = { kind: "running", days: 3, paidNext: false, ...period };
const ended: TrialView = { kind: "ended", days: 3, ...period };

describe("popupFor", () => {
  it("maps each trial view to its popup", () => {
    expect(popupFor(null)).toBeNull();
    expect(popupFor(welcome)).toBe("welcome");
    expect(popupFor(running)).toBe("running");
    expect(popupFor(ended)).toBe("ended");
  });

  it("no welcome popup in a faculty that sells nothing, no running popup once a paid period follows", () => {
    expect(popupFor({ kind: "welcome", days: 3, offers: [] })).toBeNull();
    expect(popupFor({ ...running, paidNext: true } as TrialView)).toBeNull();
  });
});

describe("popup keys", () => {
  it("one key for the welcome popup, one per trial period for the others", () => {
    expect(popupSeenKey(welcome)).toBe("tq_trial_popup:welcome");
    expect(popupSeenKey(running)).toBe("tq_trial_popup:running:t1");
    expect(popupSeenKey(ended)).toBe("tq_trial_popup:ended:t1");
  });

  it("starting the trial writes the running popup's key (no popup right after the start screen)", () => {
    expect(runningSeenKey("t1")).toBe(popupSeenKey(running));
  });

  it("sign-out removes the trial keys only", () => {
    const store = new Map([
      ["tq_trial_popup:welcome", "1"],
      ["tq_trial_popup:running:t1", "1"],
      ["tq_comments_open", "1"],
    ]);
    const storage = {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      removeItem: (k: string) => void store.delete(k),
    };
    clearTrialPopupKeys(storage);
    expect([...store.keys()]).toEqual(["tq_comments_open"]);
  });
});

describe("shouldShowPopup", () => {
  it("once per visit", () => {
    expect(shouldShowPopup({ popup: "running", pathname: "/alger/dashboard", seen: false })).toBe(true);
    expect(shouldShowPopup({ popup: "running", pathname: "/alger/dashboard", seen: true })).toBe(false);
    expect(shouldShowPopup({ popup: null, pathname: "/alger/dashboard", seen: false })).toBe(false);
  });

  it("never on the player, the subscription page, verification, staff areas or settings", () => {
    for (const path of [
      "/alger/sessions/ckx123",
      "/alger/subscription",
      "/login/confirm",
      "/verify-email/pending",
      "/admin/alger",
      "/redaction/oran/exams",
      "/settings/profile",
    ]) {
      expect(isPopupExcludedPath(path), path).toBe(true);
      expect(shouldShowPopup({ popup: "welcome", pathname: path, seen: false }), path).toBe(false);
    }
  });

  it("session builders, lists and stats pages are allowed", () => {
    for (const path of ["/alger/dashboard", "/alger/sessions/new/qcm", "/alger/sessions/qcm", "/alger/sessions/qcm/ckx1", "/alger/favorites"]) {
      expect(isPopupExcludedPath(path), path).toBe(false);
    }
  });
});

describe("trialBadgeText", () => {
  it("days and hours, then the warning during the last day, then ended", () => {
    expect(trialBadgeText(at(3 * DAY), now)).toEqual({ text: "Essai gratuit · 3 j", tone: "normal" });
    expect(trialBadgeText(at(2 * DAY + 5 * HOUR + 10 * 60_000), now)).toEqual({ text: "Essai gratuit · 2 j 5 h", tone: "normal" });
    expect(trialBadgeText(at(5 * HOUR + 12 * 60_000), now)).toEqual({ text: "Essai gratuit · 5 h 12 min", tone: "warning" });
    expect(trialBadgeText(at(30_000), now, "Essai")).toEqual({ text: "Essai · < 1 min", tone: "warning" });
    expect(trialBadgeText(at(-1), now)).toEqual({ text: "Essai terminé", tone: "ended" });
  });

  it("short time left", () => {
    expect(shortTimeLeft(timeLeft(at(DAY), now))).toBe("1 j");
    expect(shortTimeLeft(timeLeft(at(4 * HOUR), now))).toBe("4 h");
    expect(shortTimeLeft(timeLeft(at(7 * 60_000), now))).toBe("7 min");
  });

  it("share of the trial used", () => {
    expect(trialUsedPercent(at(-DAY), at(2 * DAY), now)).toBeCloseTo(33.33, 1);
    expect(trialUsedPercent(at(-4 * DAY), at(-DAY), now)).toBe(100);
  });
});

describe("trialOpensYear", () => {
  const direct = { id: "t1", via: "direct" as const, fromFacultySlug: null, fromLevelSlug: null };
  const visit = { id: "visit:fy-oran-3a", via: "visit" as const, fromFacultySlug: "alger", fromLevelSlug: "3a" };

  it("the trial's own year, or the same level by visit", () => {
    expect(trialOpensYear(running, direct)).toBe("direct");
    expect(trialOpensYear(running, visit)).toBe("visit");
    expect(trialOpensYear(running, { ...direct, id: "paid" })).toBeNull();
    expect(trialOpensYear(running, { ...visit, fromLevelSlug: "4a" })).toBeNull();
  });

  it("nothing once ended or when a paid period follows", () => {
    expect(trialOpensYear(ended, direct)).toBeNull();
    expect(trialOpensYear({ ...running, paidNext: true } as TrialView, direct)).toBeNull();
  });
});

it("Activer goes to the trial's faculty with its year's drawer", () => {
  expect(activateTrialHref(period)).toBe("/alger/subscription?buy=fy-3a#years");
});
