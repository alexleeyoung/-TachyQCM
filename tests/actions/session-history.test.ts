import { beforeEach, describe, expect, it, vi } from "vitest";

import { redirectError } from "../helpers/next";

// Server Action test: services mocked, only the action's own job runs.
const user = { id: "u1", role: "USER" };

vi.mock("next/navigation", async () => (await import("../helpers/next")).navigationMock());
vi.mock("next/cache", async () => (await import("../helpers/next")).cacheMock());
vi.mock("@/server/auth", () => ({ requireActiveUser: vi.fn(async () => user) }));
vi.mock("@/server/rate-limit", () => ({ rateLimit: vi.fn(async () => true) }));
vi.mock("@/server/faculties", () => ({
  getFacultyBySlug: vi.fn(async (slug: string) => (slug === "alger" ? { id: "f-alger" } : null)),
}));
vi.mock("@/server/session-history", () => ({
  renameSession: vi.fn(),
  deleteSession: vi.fn(),
  restartSession: vi.fn(),
}));

const actions = await import("@/actions/session-history");
const service = vi.mocked(await import("@/server/session-history"));
const { rateLimit } = vi.mocked(await import("@/server/rate-limit"));
const { requireActiveUser } = vi.mocked(await import("@/server/auth"));
const { refresh } = vi.mocked(await import("next/cache"));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const target = { facultySlug: "alger", sessionId: "s1" };

describe("renameSessionAction", () => {
  const input = { ...target, name: "  Cardio  ", expectedName: "Ancien" };

  it("refuses an empty name before any service call", async () => {
    const result = await actions.renameSessionAction({ ...input, name: "   " });
    expect(result).toEqual({ success: false, error: "Le nom ne peut pas être vide" });
    expect(service.renameSession).not.toHaveBeenCalled();
  });

  it("checks the active session, then renames with the trimmed name and refreshes", async () => {
    service.renameSession.mockResolvedValueOnce({ ok: true, name: "Cardio (2)" });
    const result = await actions.renameSessionAction(input);
    expect(requireActiveUser).toHaveBeenCalled();
    expect(rateLimit).toHaveBeenCalledWith("session-manage", "user:u1");
    expect(service.renameSession).toHaveBeenCalledWith("u1", "f-alger", "s1", "Cardio", "Ancien");
    expect(refresh).toHaveBeenCalled();
    expect(result).toEqual({ success: true, data: { name: "Cardio (2)" } });
  });

  it("maps a stale name and a missing session to their messages", async () => {
    service.renameSession.mockResolvedValueOnce({ ok: false, reason: "stale" });
    expect(await actions.renameSessionAction(input)).toEqual({
      success: false,
      error: "Cette session a été modifiée entre-temps. Recharge la page.",
    });
    service.renameSession.mockResolvedValueOnce({ ok: false, reason: "not-found" });
    expect(await actions.renameSessionAction(input)).toEqual({ success: false, error: "Cette session n'existe plus. Recharge la page." });
  });

  it("refuses an unknown faculty without calling the service", async () => {
    const result = await actions.renameSessionAction({ ...input, facultySlug: "nowhere" });
    expect(result.success).toBe(false);
    expect(service.renameSession).not.toHaveBeenCalled();
  });

  it("refuses when rate limited", async () => {
    rateLimit.mockResolvedValueOnce(false);
    const result = await actions.renameSessionAction(input);
    expect(result.success).toBe(false);
    expect(service.renameSession).not.toHaveBeenCalled();
  });
});

describe("deleteSessionAction", () => {
  it("refuses invalid input before any service call", async () => {
    expect((await actions.deleteSessionAction({ facultySlug: "alger", sessionId: "" })).success).toBe(false);
    expect(service.deleteSession).not.toHaveBeenCalled();
  });

  it("deletes in the faculty of the URL and refreshes", async () => {
    service.deleteSession.mockResolvedValueOnce({ ok: true });
    expect(await actions.deleteSessionAction(target)).toEqual({ success: true, data: null });
    expect(service.deleteSession).toHaveBeenCalledWith("u1", "f-alger", "s1");
    expect(refresh).toHaveBeenCalled();
  });

  it("maps another student's session to not found and a crash to the generic message", async () => {
    service.deleteSession.mockResolvedValueOnce({ ok: false, reason: "not-found" });
    expect(await actions.deleteSessionAction(target)).toEqual({ success: false, error: "Cette session n'existe plus. Recharge la page." });
    service.deleteSession.mockRejectedValueOnce(new Error("db down"));
    expect(await actions.deleteSessionAction(target)).toEqual({ success: false, error: "Une erreur est survenue. Réessaie." });
  });
});

describe("restartSessionAction", () => {
  it("uses the create-session bucket and opens the new session in its faculty", async () => {
    service.restartSession.mockResolvedValueOnce({ ok: true, sessionId: "s2" });
    await expect(actions.restartSessionAction(target)).rejects.toThrow(redirectError("/alger/sessions/s2"));
    expect(rateLimit).toHaveBeenCalledWith("create-session", "user:u1");
    expect(service.restartSession).toHaveBeenCalledWith("u1", "f-alger", "s1", "all");
  });

  it("passes the wrong / flagged variant and refuses an unknown one before any service call", async () => {
    service.restartSession.mockResolvedValueOnce({ ok: true, sessionId: "s3" });
    await expect(actions.restartSessionAction({ ...target, variant: "wrong" })).rejects.toThrow(redirectError("/alger/sessions/s3"));
    expect(service.restartSession).toHaveBeenCalledWith("u1", "f-alger", "s1", "wrong");
    expect((await actions.restartSessionAction({ ...target, variant: "everything" })).success).toBe(false);
    expect(service.restartSession).toHaveBeenCalledTimes(1);
  });

  it("explains an empty subset differently", async () => {
    service.restartSession.mockResolvedValueOnce({ ok: false, reason: "empty" });
    expect(await actions.restartSessionAction({ ...target, variant: "flagged" })).toEqual({
      success: false,
      error: "Aucune de ces questions n'est encore disponible.",
    });
  });

  it("maps locked and empty refusals", async () => {
    service.restartSession.mockResolvedValueOnce({ ok: false, reason: "locked" });
    expect(await actions.restartSessionAction(target)).toEqual({
      success: false,
      error: "Année verrouillée : renouvelle ton abonnement",
    });
    service.restartSession.mockResolvedValueOnce({ ok: false, reason: "empty" });
    expect(await actions.restartSessionAction(target)).toMatchObject({ success: false, error: expect.stringMatching(/Aucune question à refaire/) });
  });

  it("turns a crash into the generic message", async () => {
    service.restartSession.mockRejectedValueOnce(new Error("db down"));
    expect(await actions.restartSessionAction(target)).toEqual({ success: false, error: "La création a échoué. Réessaie." });
  });

  it("refuses when rate limited", async () => {
    rateLimit.mockResolvedValueOnce(false);
    expect((await actions.restartSessionAction(target)).success).toBe(false);
    expect(service.restartSession).not.toHaveBeenCalled();
  });
});
