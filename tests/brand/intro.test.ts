import { describe, expect, it } from "vitest";

import {
  INTRO_ARRIVE_MS,
  INTRO_HOLD_MS,
  INTRO_MAX_MS,
  INTRO_REDUCED_MS,
  INTRO_SEEN_CLASS,
  INTRO_SEEN_KEY,
  introArrivalDelay,
  introCloseDelay,
  introHeadScript,
  isIntroExcludedPath,
  shouldShowIntro,
} from "@/lib/brand/intro";

const walk = { skipped: false, reduced: false };

describe("shouldShowIntro", () => {
  it("plays on the first public or student page of the tab", () => {
    expect(shouldShowIntro("/", false)).toBe(true);
    expect(shouldShowIntro("/alger/dashboard", false)).toBe(true);
    expect(shouldShowIntro("/login", false)).toBe(true);
  });

  it("never plays again once seen in the tab", () => {
    expect(shouldShowIntro("/", true)).toBe(false);
  });

  it("never plays in the staff areas (code print page included)", () => {
    expect(shouldShowIntro("/admin", false)).toBe(false);
    expect(shouldShowIntro("/admin/oran/codes/Rentr%C3%A9e/print", false)).toBe(false);
    expect(shouldShowIntro("/redaction/alger", false)).toBe(false);
  });

  it("only excludes whole segments", () => {
    expect(isIntroExcludedPath("/administration")).toBe(false);
    expect(isIntroExcludedPath("/redactions")).toBe(false);
  });
});

describe("intro timing", () => {
  it("arrives at the end of the walk, counted from the page start", () => {
    expect(introArrivalDelay(0, walk)).toBe(INTRO_ARRIVE_MS);
    expect(introArrivalDelay(1000, walk)).toBe(INTRO_ARRIVE_MS - 1000);
    expect(introArrivalDelay(5000, walk)).toBe(0);
  });

  it("closes after holding on 20/20", () => {
    expect(introCloseDelay(0, walk)).toBe(INTRO_ARRIVE_MS + INTRO_HOLD_MS);
    expect(introCloseDelay(INTRO_ARRIVE_MS, walk)).toBe(INTRO_HOLD_MS);
  });

  it("closes at once when skipped", () => {
    expect(introArrivalDelay(300, { skipped: true, reduced: false })).toBe(0);
    expect(introCloseDelay(300, { skipped: true, reduced: false })).toBe(0);
  });

  it("shows the still scene briefly with reduced motion", () => {
    expect(introArrivalDelay(0, { skipped: false, reduced: true })).toBe(0);
    expect(introCloseDelay(200, { skipped: false, reduced: true })).toBe(INTRO_REDUCED_MS - 200);
  });

  it("never stays past the hard limit (late JavaScript)", () => {
    expect(introCloseDelay(INTRO_MAX_MS + 500, walk)).toBe(0);
    expect(INTRO_ARRIVE_MS + INTRO_HOLD_MS).toBeLessThanOrEqual(INTRO_MAX_MS);
  });
});

describe("introHeadScript", () => {
  function run(path: string, stored: string | null, storageThrows = false): boolean {
    const classes = new Set<string>();
    const env = {
      location: { pathname: path },
      sessionStorage: {
        getItem: (key: string) => {
          if (storageThrows) throw new Error("blocked");
          return key === INTRO_SEEN_KEY ? stored : null;
        },
      },
      document: { documentElement: { classList: { add: (c: string) => classes.add(c) } } },
    };
    new Function("location", "sessionStorage", "document", introHeadScript())(env.location, env.sessionStorage, env.document);
    return classes.has(INTRO_SEEN_CLASS);
  }

  it("hides the intro when seen in this tab", () => {
    expect(run("/", "1")).toBe(true);
  });

  it("keeps it on a first visit", () => {
    expect(run("/", null)).toBe(false);
    expect(run("/oran/dashboard", null)).toBe(false);
  });

  it("hides it on staff pages", () => {
    expect(run("/admin/alger", null)).toBe(true);
    expect(run("/redaction", null)).toBe(true);
  });

  it("agrees with shouldShowIntro", () => {
    for (const path of ["/", "/admin", "/admin/x", "/administration", "/redaction/oran", "/alger"]) {
      for (const seen of [true, false]) {
        expect(run(path, seen ? "1" : null)).toBe(!shouldShowIntro(path, seen));
      }
    }
  });

  it("never throws when storage is blocked", () => {
    expect(run("/", null, true)).toBe(false);
  });
});
