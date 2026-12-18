import { beforeEach, describe, expect, it, vi } from "vitest";

import { homeFor, isEditorRoute, isProtectedRoute, staffAreaRedirect } from "@/lib/auth/routes";
import { PERMISSIONS, can, type Permission } from "@/lib/permissions";
import { decodeLastPath, lastPathCookie, lastPathFor, viewOfPath, workAreaFor } from "@/lib/view";
import { isWorkNavActive, workNavFor } from "@/lib/work-navigation";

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

// Staff pages re-read the role from the database (`dbRole`, defaults to the token's role)
const dbRole = vi.hoisted(() => ({ current: null as string | null }));
vi.mock("@/server/staff-faculties", () => ({
  loadStaffAccess: vi.fn(async () => ({ role: dbRole.current ?? session.current?.user.role, facultyIds: [] })),
}));

const { requirePermission } = await import("@/server/auth");

const SUB_ADMIN_ALLOWED: Permission[] = ["editor.access", "exam.manage", "course.create", "question.create", "question.editOwn", "question.importOwn", "reports.handleOwn", "comments.moderateOwn"];

describe("can", () => {
  it("lets admins do everything", () => {
    for (const p of PERMISSIONS) expect(can("ADMIN", p)).toBe(true);
  });

  it("lets sub admins type exams and courses, never the structure", () => {
    for (const p of PERMISSIONS) expect(can("SUB_ADMIN", p)).toBe(SUB_ADMIN_ALLOWED.includes(p));
  });

  it("gives students no staff permission", () => {
    for (const p of PERMISSIONS) expect(can("USER", p)).toBe(false);
    expect(can(null, "admin.access")).toBe(false);
  });
});

describe("staff routes", () => {
  it("protects the question workspace", () => {
    expect(isEditorRoute("/redaction")).toBe(true);
    expect(isEditorRoute("/redaction/questions")).toBe(true);
    expect(isEditorRoute("/redactions")).toBe(false);
    expect(isProtectedRoute("/redaction")).toBe(true);
  });

  it("keeps /admin for admins: sub admins go to their workspace, students to the dashboard", () => {
    expect(staffAreaRedirect("/admin/payments", "ADMIN")).toBeNull();
    expect(staffAreaRedirect("/admin", "SUB_ADMIN")).toBe("/redaction");
    expect(staffAreaRedirect("/admin/users", "USER")).toBe("/continue");
    expect(staffAreaRedirect("/admin/users", "USER", "oran")).toBe("/oran/dashboard");
  });

  it("opens /redaction to staff only", () => {
    expect(staffAreaRedirect("/redaction", "ADMIN")).toBeNull();
    expect(staffAreaRedirect("/redaction", "SUB_ADMIN")).toBeNull();
    expect(staffAreaRedirect("/redaction", "USER", "alger")).toBe("/alger/dashboard");
    expect(staffAreaRedirect("/alger/dashboard", "USER")).toBeNull();
  });

  it("sends each role home: students to their last faculty (R2), else /continue", () => {
    expect(homeFor("ADMIN")).toBe("/admin");
    expect(homeFor("ADMIN", "oran")).toBe("/admin");
    expect(homeFor("SUB_ADMIN")).toBe("/redaction");
    expect(homeFor("USER", "oran")).toBe("/oran/dashboard");
    expect(homeFor("USER")).toBe("/continue");
    expect(homeFor("USER", "admin")).toBe("/continue");
  });
});

describe("requirePermission", () => {
  beforeEach(() => {
    session.current = null;
  });

  function signInAs(role: "ADMIN" | "SUB_ADMIN" | "USER") {
    session.current = { user: { id: "u1", role, sessionId: "s1", status: "active", verified: true } };
  }

  it("redirects to /login without a session", async () => {
    await expect(requirePermission("admin.access")).rejects.toThrow("REDIRECT:/login");
  });

  it("sends a sub admin to the workspace on admin-only pages", async () => {
    signInAs("SUB_ADMIN");
    await expect(requirePermission("payments.review")).rejects.toThrow("REDIRECT:/redaction");
    await expect(requirePermission("editor.access")).resolves.toMatchObject({ role: "SUB_ADMIN" });
  });

  it("sends a student to the dashboard", async () => {
    signInAs("USER");
    await expect(requirePermission("editor.access")).rejects.toThrow("REDIRECT:/continue");
  });

  it("uses the role from the database on staff pages: a demoted sub admin loses access", async () => {
    signInAs("SUB_ADMIN");
    dbRole.current = "USER";
    try {
      await expect(requirePermission("editor.access")).rejects.toThrow("REDIRECT:/continue");
    } finally {
      dbRole.current = null;
    }
  });

  it("treats a login waiting on /login/confirm as signed out", async () => {
    session.current = { user: { id: "u1", role: "USER", sessionId: "s1", status: "pending" } };
    await expect(requirePermission("admin.access")).rejects.toThrow("REDIRECT:/login");
  });
});

describe("views", () => {
  it("gives each staff role its work area", () => {
    expect(workAreaFor("ADMIN")).toBe("admin");
    expect(workAreaFor("SUB_ADMIN")).toBe("editor");
    expect(workAreaFor("USER")).toBeNull();
  });

  it("knows which view a path belongs to", () => {
    expect(viewOfPath("/alger/dashboard?year=3a")).toBe("student");
    expect(viewOfPath("/oran/sessions/abc?q=3")).toBe("student");
    expect(viewOfPath("/alger")).toBeNull();
    expect(viewOfPath("/admin/payments")).toBe("admin");
    expect(viewOfPath("/redaction")).toBe("editor");
    expect(viewOfPath("/login")).toBeNull();
  });

  it("returns to the remembered page only when it belongs to that view", () => {
    expect(lastPathFor("student", "/alger/sessions/new/exam?year=3a")).toBe("/alger/sessions/new/exam?year=3a");
    // Old URLs from before faculty spaces aren't student pages anymore
    expect(lastPathFor("student", "/sessions/new/exam")).toBe("/continue");
    expect(lastPathFor("admin", "/admin/payments")).toBe("/admin/payments");
    expect(lastPathFor("admin", "/redaction")).toBe("/admin");
    expect(lastPathFor("student", "/admin")).toBe("/continue");
    expect(lastPathFor("editor", undefined)).toBe("/redaction");
  });

  it("refuses other origins and auth pages", () => {
    expect(lastPathFor("student", "https://evil.example/alger/dashboard")).toBe("/continue");
    expect(lastPathFor("student", "//evil.example/alger/dashboard")).toBe("/continue");
    expect(lastPathFor("student", "/login")).toBe("/continue");
  });

  it("round-trips the remembered path through the cookie", () => {
    const cookie = lastPathCookie("student", "/dashboard?year=3a");
    expect(cookie.startsWith("tq_last_student=")).toBe(true);
    const value = cookie.split(";")[0].split("=").slice(1).join("=");
    expect(decodeLastPath(value)).toBe("/dashboard?year=3a");
    expect(lastPathCookie("admin", "/admin").startsWith("tq_last_work=")).toBe(true);
    expect(decodeLastPath("%E0%A4%A")).toBeUndefined();
  });
});

describe("work navigation", () => {
  const labels = (area: "admin" | "editor", role: "ADMIN" | "SUB_ADMIN") =>
    workNavFor(area, role).flatMap((s) => s.items.map((i) => i.label));

  it("shows admins only the global section outside a faculty", () => {
    expect(workNavFor("admin", "ADMIN").map((s) => s.title)).toEqual(["Toutes les facultés"]);
    expect(labels("admin", "ADMIN")).toEqual(["Facultés", "Niveaux", "Paiements", "Utilisateurs", "Journal d'audit"]);
  });

  it("puts the faculty's sections above the global one inside a faculty", () => {
    const nav = workNavFor("admin", "ADMIN", "oran");
    expect(nav.map((s) => s.title)).toEqual([undefined, "Contenu", "Suivi", "Toutes les facultés"]);
    expect(nav[1].items.map((i) => i.href)).toEqual([
      "/admin/oran/structure",
      "/admin/oran/exams",
      "/admin/oran/questions",
      "/admin/oran/import",
    ]);
    expect(nav[0].items[0]).toMatchObject({ href: "/admin/oran", exact: true });
  });

  it("matches nav items on their sub-pages, home items only exactly, query ignored", () => {
    expect(isWorkNavActive("/admin/oran/exams/x1", { href: "/admin/oran/exams" })).toBe(true);
    expect(isWorkNavActive("/admin/oran/exams", { href: "/admin/oran", exact: true })).toBe(false);
    expect(isWorkNavActive("/admin/faculties", { href: "/admin/faculties?tab=levels" })).toBe(false);
    const faculties = { href: "/admin", exact: true, alsoActiveOn: ["/admin/faculties"] };
    expect(isWorkNavActive("/admin/faculties", faculties)).toBe(true);
    expect(isWorkNavActive("/admin/faculties/abc", faculties)).toBe(true);
    expect(isWorkNavActive("/admin/oran", faculties)).toBe(false);
    expect(isWorkNavActive("/admin/oranais", { href: "/admin/oran" })).toBe(false);
  });

  it("never shows admin items to a sub admin", () => {
    expect(workNavFor("admin", "SUB_ADMIN")).toEqual([]);
  });

  it("gives the workspace its own items, inside the faculty of the URL", () => {
    expect(labels("editor", "SUB_ADMIN")).toEqual(["Mes facultés"]);
    const nav = workNavFor("editor", "SUB_ADMIN", "oran");
    expect(nav.flatMap((s) => s.items.map((i) => i.label))).toEqual(["Accueil", "Examens", "Mes questions", "Import", "Signalements", "Commentaires"]);
    // Sub admins import into their faculties; the admin import stays admin only
    expect(nav[0].items.find((i) => i.label === "Import")).toMatchObject({ href: "/redaction/oran/import", ready: true, permission: "question.importOwn" });
    expect(can("SUB_ADMIN", "question.importOwn") && !can("SUB_ADMIN", "question.import") && !can("USER", "question.importOwn")).toBe(true);
    expect(nav[0].items[0]).toMatchObject({ href: "/redaction/oran", exact: true });
    expect(nav[0].items[1]).toMatchObject({ href: "/redaction/oran/exams", ready: true });
    expect(nav[0].items[2].href).toBe("/redaction/oran/questions");
    // A case page belongs to its exam
    expect(isWorkNavActive("/redaction/oran/cases/c1", nav[0].items[1])).toBe(true);
  });
});
