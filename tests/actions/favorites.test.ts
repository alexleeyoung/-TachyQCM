import { beforeEach, describe, expect, it, vi } from "vitest";

import { redirectError } from "../helpers/next";

// Server Action test: the services (src/server) are mocked, only the action's own logic runs
// (input validation, auth and rate-limit order, refusal messages, error handling, redirect).
const user = { id: "u1", role: "USER" };

vi.mock("next/navigation", async () => (await import("../helpers/next")).navigationMock());
vi.mock("@/server/auth", () => ({
  requireUser: vi.fn(async () => user),
  requireActiveUser: vi.fn(async () => user),
  assertActiveSession: vi.fn(async () => {}),
}));
vi.mock("@/server/rate-limit", () => ({ rateLimit: vi.fn(async () => true) }));
vi.mock("@/server/faculties", () => ({
  getFacultyBySlug: vi.fn(async (slug: string) => (slug === "alger" ? { id: "f-alger" } : null)),
  getFacultySlugOfYear: vi.fn(async () => "alger"),
}));
vi.mock("@/server/favorites", () => ({
  getFavoriteDetail: vi.fn(),
  removeFavorite: vi.fn(),
  restoreFavorite: vi.fn(),
  createFavoritesSession: vi.fn(),
}));

const actions = await import("@/actions/favorites");
const favorites = vi.mocked(await import("@/server/favorites"));
const { rateLimit } = vi.mocked(await import("@/server/rate-limit"));
const { assertActiveSession } = vi.mocked(await import("@/server/auth"));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("removeFavoriteAction", () => {
  it("refuses invalid input without calling the service", async () => {
    const result = await actions.removeFavoriteAction({ questionId: "" });
    expect(result).toEqual({ success: false, error: "Question introuvable." });
    expect(favorites.removeFavorite).not.toHaveBeenCalled();
  });

  it("checks the active session and returns the starring date", async () => {
    favorites.removeFavorite.mockResolvedValueOnce({ ok: true, createdAt: new Date("2026-12-01T10:00:00Z") });
    const result = await actions.removeFavoriteAction({ questionId: "q1" });
    expect(assertActiveSession).toHaveBeenCalledWith(user);
    expect(favorites.removeFavorite).toHaveBeenCalledWith("u1", "q1");
    expect(result).toEqual({ success: true, data: { createdAt: "2026-12-01T10:00:00.000Z" } });
  });

  it("refuses when rate limited", async () => {
    rateLimit.mockResolvedValueOnce(false);
    const result = await actions.removeFavoriteAction({ questionId: "q1" });
    expect(result.success).toBe(false);
    expect(favorites.removeFavorite).not.toHaveBeenCalled();
  });

  it("returns a generic message when the service throws", async () => {
    favorites.removeFavorite.mockRejectedValueOnce(new Error("db down"));
    const result = await actions.removeFavoriteAction({ questionId: "q1" });
    expect(result).toEqual({ success: false, error: "Une erreur est survenue. Réessaie." });
  });
});

describe("favoriteDetailAction", () => {
  it("refuses an unknown faculty", async () => {
    const result = await actions.favoriteDetailAction({ facultySlug: "nowhere", questionId: "q1" });
    expect(result).toEqual({ success: false, error: "Question introuvable." });
    expect(favorites.getFavoriteDetail).not.toHaveBeenCalled();
  });

  it("reads the detail in the faculty of the URL", async () => {
    favorites.getFavoriteDetail.mockResolvedValueOnce({ ok: false } as never);
    const result = await actions.favoriteDetailAction({ facultySlug: "alger", questionId: "q1" });
    expect(favorites.getFavoriteDetail).toHaveBeenCalledWith("u1", "f-alger", "q1");
    expect(result).toEqual({ success: false, error: "Cette question n'est plus dans tes favoris." });
  });
});

describe("createFavoritesSessionAction", () => {
  const input = { yearId: "y1", moduleIds: ["m1", "m1"], types: [] };

  it("dedupes module ids and redirects to the session in its faculty", async () => {
    favorites.createFavoritesSession.mockResolvedValueOnce({ ok: true, sessionId: "s9" } as never);
    await expect(actions.createFavoritesSessionAction(input)).rejects.toThrow(redirectError("/alger/sessions/s9"));
    expect(favorites.createFavoritesSession).toHaveBeenCalledWith("u1", { yearId: "y1", moduleIds: ["m1"], types: [] });
  });

  it("maps a refusal to its message", async () => {
    favorites.createFavoritesSession.mockResolvedValueOnce({ ok: false, reason: "empty" } as never);
    const result = await actions.createFavoritesSessionAction(input);
    expect(result).toEqual({ success: false, error: "Aucune question en favori ne correspond à ces filtres." });
  });
});
