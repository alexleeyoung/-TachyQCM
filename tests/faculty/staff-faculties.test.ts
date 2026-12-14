import { beforeEach, describe, expect, it, vi } from "vitest";

import { editorFacultyPath, editorFacultySlugOfPath } from "@/lib/faculty/paths";
import { editorHomeTarget, facultyAccessRedirect, shapeStaffFacultyIds } from "@/lib/faculty/staff";
import { levelNotOpenMessage, planTransfer } from "@/lib/subscriptions/transfer";
import { lastPathFor } from "@/lib/view";

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; role: string; sessionId: string; status: string; verified?: boolean } } }));
const assigned = vi.hoisted(() => ({ ids: [] as string[] }));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => session.current), signOut: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/server/faculties", () => ({
  getFacultyBySlug: vi.fn(async (slug: string) =>
    ["alger", "oran"].includes(slug) ? { id: `f-${slug}`, slug, name: slug, isActive: true } : null,
  ),
}));
vi.mock("@/server/staff-faculties", () => ({
  loadStaffFacultyIds: vi.fn(async (user: { role: string }) =>
    user.role === "ADMIN" ? ["f-alger", "f-oran"] : user.role === "SUB_ADMIN" ? assigned.ids : [],
  ),
  // The role is re-read from the database on staff pages: here it matches the token
  loadStaffAccess: vi.fn(async () => {
    const role = session.current?.user.role ?? "USER";
    return { role, facultyIds: role === "ADMIN" ? ["f-alger", "f-oran"] : role === "SUB_ADMIN" ? assigned.ids : [] };
  }),
}));

const { requireFacultyAccess } = await import("@/server/auth");

describe("getStaffFacultyIds shaping", () => {
  const all = ["f-alger", "f-oran", "f-const"];

  it("gives admins every faculty", () => {
    expect(shapeStaffFacultyIds("ADMIN", all, [])).toEqual(all);
  });

  it("gives sub admins their assignments only, in faculty order", () => {
    expect(shapeStaffFacultyIds("SUB_ADMIN", all, ["f-const", "f-alger"])).toEqual(["f-alger", "f-const"]);
    expect(shapeStaffFacultyIds("SUB_ADMIN", all, ["f-gone"])).toEqual([]);
  });

  it("gives students nothing", () => {
    expect(shapeStaffFacultyIds("USER", all, ["f-alger"])).toEqual([]);
  });
});

describe("facultyAccessRedirect", () => {
  it("lets an admin in anywhere", () => {
    expect(facultyAccessRedirect("ADMIN", "editor.access", "f-oran", ["f-alger", "f-oran"])).toBeNull();
  });

  it("lets an assigned sub admin in, sends an unassigned one back to the workspace", () => {
    expect(facultyAccessRedirect("SUB_ADMIN", "editor.access", "f-oran", ["f-oran"])).toBeNull();
    expect(facultyAccessRedirect("SUB_ADMIN", "editor.access", "f-alger", ["f-oran"])).toBe("/redaction");
    // Assigned, but the permission is admin-only
    expect(facultyAccessRedirect("SUB_ADMIN", "structure.manage", "f-oran", ["f-oran"])).toBe("/redaction");
  });

  it("sends students to their own home", () => {
    expect(facultyAccessRedirect("USER", "editor.access", "f-oran", [], "oran")).toBe("/oran/dashboard");
    expect(facultyAccessRedirect("USER", "editor.access", "f-oran", [])).toBe("/continue");
  });
});

describe("requireFacultyAccess", () => {
  beforeEach(() => {
    session.current = null;
    assigned.ids = [];
  });

  const signInAs = (role: "ADMIN" | "SUB_ADMIN" | "USER") => {
    session.current = { user: { id: `u-${role}`, role, sessionId: "s1", status: "active", verified: true } };
  };

  it("admin: any faculty", async () => {
    signInAs("ADMIN");
    await expect(requireFacultyAccess("editor.access", "alger")).resolves.toMatchObject({ faculty: { id: "f-alger" } });
  });

  it("assigned sub admin: their faculty; another one sends them back to /redaction", async () => {
    signInAs("SUB_ADMIN");
    assigned.ids = ["f-oran"];
    await expect(requireFacultyAccess("editor.access", "oran")).resolves.toMatchObject({ faculty: { slug: "oran" } });
    await expect(requireFacultyAccess("editor.access", "alger")).rejects.toThrow("REDIRECT:/redaction");
  });

  it("unassigned sub admin: refused everywhere", async () => {
    signInAs("SUB_ADMIN");
    await expect(requireFacultyAccess("editor.access", "oran")).rejects.toThrow("REDIRECT:/redaction");
  });

  it("student: their home; unknown faculty: 404; no session: login", async () => {
    signInAs("USER");
    await expect(requireFacultyAccess("editor.access", "oran")).rejects.toThrow("REDIRECT:/continue");
    await expect(requireFacultyAccess("editor.access", "nowhere")).rejects.toThrow("NOT_FOUND");
    session.current = null;
    await expect(requireFacultyAccess("editor.access", "oran")).rejects.toThrow("REDIRECT:/login");
  });
});

describe("workspace paths", () => {
  it("builds and reads /redaction/<slug>", () => {
    expect(editorFacultyPath("oran")).toBe("/redaction/oran");
    expect(editorFacultyPath("oran", "/questions")).toBe("/redaction/oran/questions");
    expect(editorFacultySlugOfPath("/redaction/oran/questions")).toBe("oran");
    expect(editorFacultySlugOfPath("/redaction")).toBeNull();
    expect(editorFacultySlugOfPath("/admin/oran")).toBeNull();
  });

  it("E2 / E3: one faculty goes straight in, none shows the message", () => {
    expect(editorHomeTarget([])).toEqual({ kind: "none" });
    expect(editorHomeTarget([{ slug: "oran" }])).toEqual({ kind: "faculty", slug: "oran" });
    expect(editorHomeTarget([{ slug: "oran" }, { slug: "alger" }])).toEqual({ kind: "cards" });
  });

  it("the switcher's Questions link reopens the last workspace page", () => {
    expect(lastPathFor("editor", "/redaction/oran")).toBe("/redaction/oran");
    expect(lastPathFor("editor", "/admin/oran")).toBe("/redaction");
  });
});

describe("planTransfer", () => {
  const DAY = 86_400_000;
  const now = new Date("2026-12-04T10:00:00Z");
  const at = (days: number) => new Date(now.getTime() + days * DAY);

  it("an active period keeps its days left and ends now", () => {
    const plan = planTransfer({ startsAt: at(-82), expiresAt: at(283) }, null, now)!;
    expect(plan.daysKept).toBe(283);
    expect(plan.started).toBe(true);
    expect(plan.old).toEqual({ startsAt: at(-82), expiresAt: now });
    expect(plan.next).toEqual({ startsAt: now, expiresAt: at(283) });
  });

  it("a period that hasn't started keeps its whole length and is moved", () => {
    const plan = planTransfer({ startsAt: at(100), expiresAt: at(465) }, null, now)!;
    expect(plan.daysKept).toBe(365);
    expect(plan.started).toBe(false);
    expect(plan.old.expiresAt).toEqual(now);
    expect(plan.old.startsAt.getTime()).toBeLessThan(now.getTime());
    expect(plan.next).toEqual({ startsAt: now, expiresAt: at(365) });
  });

  it("starts after the target year's current expiry when it is still active", () => {
    const plan = planTransfer({ startsAt: at(-82), expiresAt: at(283) }, at(40), now)!;
    expect(plan.next).toEqual({ startsAt: at(40), expiresAt: at(323) });
    // An expired target period doesn't push the start
    expect(planTransfer({ startsAt: at(-82), expiresAt: at(283) }, at(-5), now)!.next.startsAt).toEqual(now);
  });

  it("refuses a period that is already over, and rounds partial days up", () => {
    expect(planTransfer({ startsAt: at(-400), expiresAt: at(-35) }, null, now)).toBeNull();
    expect(planTransfer({ startsAt: at(-1), expiresAt: new Date(now.getTime() + DAY / 2) }, null, now)!.daysKept).toBe(1);
  });

  it("a period starting exactly now still ends after it starts", () => {
    const plan = planTransfer({ startsAt: now, expiresAt: at(365) }, null, now)!;
    expect(plan.old.startsAt.getTime()).toBeLessThan(plan.old.expiresAt.getTime());
    expect(plan.daysKept).toBe(365);
  });

  it("names a level that isn't open", () => {
    expect(levelNotOpenMessage({ name: "3ème année", unlocksAllYears: false }, "Oran")).toBe("La 3ème année n'est pas ouverte à Oran");
    expect(levelNotOpenMessage({ name: "Résidanat", unlocksAllYears: true }, "Oran")).toBe("Le Résidanat n'est pas ouvert à Oran");
  });
});
