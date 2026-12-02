import { describe, expect, it } from "vitest";

import { computeGrantWindow, coverageStatus, daysLeft } from "@/lib/subscriptions/renewal";

const now = new Date("2026-12-02T10:00:00Z");
const at = (iso: string) => new Date(iso);

describe("computeGrantWindow", () => {
  it("starts now for a first subscription", () => {
    expect(computeGrantWindow(null, now)).toEqual({ startsAt: now, expiresAt: at("2027-12-02T10:00:00Z") });
  });

  it("starts now when the previous one has expired (no back-dating)", () => {
    expect(computeGrantWindow(at("2026-06-01T00:00:00Z"), now).startsAt).toEqual(now);
  });

  it("starts at the current expiry when the year is still active (no day lost)", () => {
    const current = at("2026-12-20T00:00:00Z");
    expect(computeGrantWindow(current, now)).toEqual({ startsAt: current, expiresAt: at("2027-12-20T00:00:00Z") });
  });

  it("stacks after the latest period when renewing twice", () => {
    const afterFirstRenewal = at("2027-12-20T00:00:00Z");
    expect(computeGrantWindow(afterFirstRenewal, now).expiresAt).toEqual(at("2028-12-20T00:00:00Z"));
  });
});

describe("coverageStatus / daysLeft", () => {
  it("is active with more than 30 days left", () => {
    expect(coverageStatus(at("2027-03-01T00:00:00Z"), now)).toBe("active");
  });

  it("is expiring under 30 days", () => {
    expect(coverageStatus(at("2026-12-20T00:00:00Z"), now)).toBe("expiring");
    expect(daysLeft(at("2026-12-20T00:00:00Z"), now)).toBe(18);
  });

  it("is expired after the end, with 0 days left", () => {
    expect(coverageStatus(at("2026-12-01T00:00:00Z"), now)).toBe("expired");
    expect(daysLeft(at("2026-12-01T00:00:00Z"), now)).toBe(0);
  });
});
