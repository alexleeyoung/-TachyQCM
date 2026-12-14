import { beforeEach, describe, expect, it, vi } from "vitest";

import { safeCallbackUrl, isAdminRoute, isProtectedRoute } from "@/lib/auth/routes";

// requireRole reads the session through @/lib/auth and redirects with next/navigation: both mocked
const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; role: string; sessionId: string; status: string; verified?: boolean } } }));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => session.current), signOut: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
// getSessionUser marks the render as per-request; there is no request in tests
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

const { requireRole, requireSignedIn, requireUser } = await import("@/server/auth");

function signInAs(role: "ADMIN" | "SUB_ADMIN" | "USER" | null) {
  session.current = role ? { user: { id: "u1", role, sessionId: "s1", status: "active", verified: true } } : null;
}

describe("requireRole", () => {
  beforeEach(() => signInAs(null));

  it("redirects to /login without a session", async () => {
    await expect(requireRole("ADMIN")).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects a student away from admin-only actions", async () => {
    signInAs("USER");
    await expect(requireRole("ADMIN", "SUB_ADMIN")).rejects.toThrow("REDIRECT:/continue");
  });

  it("refuses a sub admin on an admin-only action", async () => {
    signInAs("SUB_ADMIN");
    await expect(requireRole("ADMIN")).rejects.toThrow("REDIRECT:/continue");
  });

  it("returns the user when the role is allowed", async () => {
    signInAs("SUB_ADMIN");
    await expect(requireRole("ADMIN", "SUB_ADMIN")).resolves.toEqual({ id: "u1", role: "SUB_ADMIN", sessionId: "s1", verified: true });
  });

  it("requireUser returns any signed-in user", async () => {
    signInAs("USER");
    await expect(requireUser()).resolves.toMatchObject({ id: "u1", role: "USER" });
  });

  it("requireUser sends an unverified student to the waiting screen, never staff", async () => {
    session.current = { user: { id: "u1", role: "USER", sessionId: "s1", status: "active", verified: false } };
    await expect(requireUser()).rejects.toThrow("REDIRECT:/verify-email/pending");
    await expect(requireSignedIn()).resolves.toMatchObject({ id: "u1", verified: false });
    session.current = { user: { id: "u1", role: "SUB_ADMIN", sessionId: "s1", status: "active", verified: false } };
    await expect(requireUser()).resolves.toMatchObject({ role: "SUB_ADMIN" });
  });
});

describe("route rules", () => {
  it("protects the student area and the admin panel", () => {
    expect(isProtectedRoute("/alger/dashboard")).toBe(true);
    expect(isProtectedRoute("/oran/sessions/abc")).toBe(true);
    expect(isProtectedRoute("/admin/users")).toBe(true);
    expect(isAdminRoute("/admin")).toBe(true);
  });

  it("leaves public pages open, faculty landing pages included", () => {
    for (const path of ["/", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/api/webhooks/chargily", "/alger", "/oran/inconnu"]) {
      expect(isProtectedRoute(path), path).toBe(false);
    }
    expect(isProtectedRoute("/alger/dashboards-fake")).toBe(false);
  });

  it("only accepts same-origin callback paths, faculty paths included", () => {
    expect(safeCallbackUrl("/alger/dashboard?year=3a")).toBe("/alger/dashboard?year=3a");
    expect(safeCallbackUrl("https://evil.example")).toBe("/continue");
    expect(safeCallbackUrl("//evil.example")).toBe("/continue");
    expect(safeCallbackUrl("/\\evil.example")).toBe("/continue");
    expect(safeCallbackUrl("/login")).toBe("/continue");
    expect(safeCallbackUrl(undefined)).toBe("/continue");
  });
});
