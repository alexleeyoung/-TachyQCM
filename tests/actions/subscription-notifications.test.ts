import { beforeEach, describe, expect, it, vi } from "vitest";

import { redirectError } from "../helpers/next";

// Server Action test: services mocked, only the action's own logic runs.
const user = { id: "u1", role: "USER" };

vi.mock("next/navigation", async () => (await import("../helpers/next")).navigationMock());
vi.mock("@/server/auth", () => ({ requireActiveUser: vi.fn(async () => user) }));
vi.mock("@/server/notifications", () => ({ unreadCount: vi.fn(async () => 2) }));
vi.mock("@/server/subscription-notifications", () => ({
  getPendingActivations: vi.fn(),
  markActivationsSeen: vi.fn(async () => 1),
}));

const actions = await import("@/actions/subscription-notifications");
const service = vi.mocked(await import("@/server/subscription-notifications"));
const { requireActiveUser } = vi.mocked(await import("@/server/auth"));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("dismissActivationsAction", () => {
  it("refuses invalid input before any service call", async () => {
    for (const input of [{ ids: [] }, { ids: [""] }, {}, { ids: Array.from({ length: 21 }, (_, i) => `n${i}`) }]) {
      expect(await actions.dismissActivationsAction(input)).toEqual({ success: false, error: "Données invalides." });
    }
    expect(requireActiveUser).not.toHaveBeenCalled();
    expect(service.markActivationsSeen).not.toHaveBeenCalled();
  });

  it("marks the user's own ids (deduped) and returns the unread count", async () => {
    const result = await actions.dismissActivationsAction({ ids: ["n1", "n1", "n2"] });
    expect(service.markActivationsSeen).toHaveBeenCalledWith("u1", ["n1", "n2"]);
    expect(result).toEqual({ success: true, data: { unread: 2 } });
  });

  it("signs a replaced session out (requireActiveUser redirects)", async () => {
    requireActiveUser.mockRejectedValueOnce(redirectError("/login?reason=replaced"));
    await expect(actions.dismissActivationsAction({ ids: ["n1"] })).rejects.toThrow();
    expect(service.markActivationsSeen).not.toHaveBeenCalled();
  });

  it("turns a thrown error into the generic message", async () => {
    service.markActivationsSeen.mockRejectedValueOnce(new Error("db"));
    expect(await actions.dismissActivationsAction({ ids: ["n1"] })).toEqual({ success: false, error: "Une erreur est survenue. Réessaie." });
  });
});

describe("pendingActivationsAction", () => {
  it("returns the pending activations of the user", async () => {
    service.getPendingActivations.mockResolvedValueOnce({ items: [], total: 0 });
    expect(await actions.pendingActivationsAction()).toEqual({ success: true, data: { items: [], total: 0 } });
    expect(service.getPendingActivations).toHaveBeenCalledWith("u1");
  });

  it("turns a thrown error into the generic message", async () => {
    service.getPendingActivations.mockRejectedValueOnce(new Error("db"));
    expect(await actions.pendingActivationsAction()).toEqual({ success: false, error: "Une erreur est survenue. Réessaie." });
  });
});
