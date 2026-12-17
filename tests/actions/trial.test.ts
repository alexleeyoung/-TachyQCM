import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRIAL_REFUSAL_MESSAGES, type TrialRefusal } from "@/lib/subscriptions/trial";

const user = { id: "u1", role: "USER" };

vi.mock("next/cache", async () => (await import("../helpers/next")).cacheMock());
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers({ "x-forwarded-for": "1.2.3.4" })) }));
vi.mock("@/server/auth", () => ({ requireActiveUser: vi.fn(async () => user) }));
vi.mock("@/server/rate-limit", () => ({
  checkRateLimits: vi.fn(async () => ({ success: true, remaining: 1, reset: 0 })),
  clientIp: (h: Headers) => h.get("x-forwarded-for") ?? "unknown",
}));
vi.mock("@/server/faculties", () => ({
  getFacultyBySlug: vi.fn(async (slug: string) => (slug === "alger" ? { id: "f-alger" } : null)),
}));
vi.mock("@/server/trial", () => ({ startTrial: vi.fn() }));

const { startTrialAction } = await import("@/actions/trial");
const { startTrial } = vi.mocked(await import("@/server/trial"));
const { checkRateLimits } = vi.mocked(await import("@/server/rate-limit"));
const { requireActiveUser } = vi.mocked(await import("@/server/auth"));
const { refresh } = vi.mocked(await import("next/cache"));

const input = { facultySlug: "alger", facultyYearId: "fy-3a" };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("startTrialAction", () => {
  it("refuses invalid input before any check or service call", async () => {
    const result = await startTrialAction({ facultySlug: "", facultyYearId: "" });
    expect(result.success).toBe(false);
    expect(requireActiveUser).not.toHaveBeenCalled();
    expect(startTrial).not.toHaveBeenCalled();
  });

  it("checks the active session and limits per IP and per user", async () => {
    startTrial.mockResolvedValueOnce({ ok: true, subscriptionId: "s1", expiresAt: new Date(), facultySlug: "alger", levelSlug: "3a" });
    await startTrialAction(input);
    expect(requireActiveUser).toHaveBeenCalled();
    expect(checkRateLimits).toHaveBeenCalledWith([
      ["trial", "ip:1.2.3.4"],
      ["trial-user", "user:u1"],
    ]);
  });

  it("refuses when rate limited", async () => {
    checkRateLimits.mockResolvedValueOnce({ success: false, remaining: 0, reset: 0 });
    const result = await startTrialAction(input);
    expect(result).toEqual({ success: false, error: "Trop de tentatives. Réessaie plus tard." });
    expect(startTrial).not.toHaveBeenCalled();
  });

  it("refuses an unknown faculty", async () => {
    const result = await startTrialAction({ ...input, facultySlug: "nowhere" });
    expect(result).toEqual({ success: false, error: TRIAL_REFUSAL_MESSAGES["not-on-sale"] });
    expect(startTrial).not.toHaveBeenCalled();
  });

  const codes: TrialRefusal[] = ["off", "not-student", "unverified", "already-used", "has-subscription", "not-on-sale"];
  it.each(codes)("maps the refusal %s to its French message", async (code) => {
    startTrial.mockResolvedValueOnce({ ok: false, code });
    const result = await startTrialAction(input);
    expect(result).toEqual({ success: false, error: TRIAL_REFUSAL_MESSAGES[code] });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("returns a generic message when the service throws", async () => {
    startTrial.mockRejectedValueOnce(new Error("db down"));
    const result = await startTrialAction(input);
    expect(result).toEqual({ success: false, error: "Une erreur est survenue. Réessaie." });
  });

  it("starts the trial in the URL's faculty and returns the dashboard of that level", async () => {
    const expiresAt = new Date("2026-12-20T13:05:00Z");
    startTrial.mockResolvedValueOnce({ ok: true, subscriptionId: "s1", expiresAt, facultySlug: "alger", levelSlug: "3a" });
    const result = await startTrialAction(input);
    expect(startTrial).toHaveBeenCalledWith("u1", "f-alger", "fy-3a");
    expect(refresh).toHaveBeenCalled();
    expect(result).toEqual({
      success: true,
      data: { dashboardHref: "/alger/dashboard?year=3a", subscriptionId: "s1", expiresAt: expiresAt.toISOString() },
    });
  });
});
