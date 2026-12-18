import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminError } from "@/lib/admin/action-result";
import { can, type Permission } from "@/lib/permissions";
import type { Role } from "@/lib/auth/roles";

import { redirectError } from "../helpers/next";

// Exams are created by admins and sub admins (direct publish). The services are mocked;
// the permission rules and the faculty guard are the real ones.
const session = vi.hoisted(() => ({ user: { id: "s1", role: "SUB_ADMIN" as string }, faculties: ["f-oran"] as string[] }));

vi.mock("next/navigation", async () => (await import("../helpers/next")).navigationMock());
vi.mock("next/cache", async () => (await import("../helpers/next")).cacheMock());
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/auth", async () => {
  const { redirect } = await import("next/navigation");
  return {
    requirePermission: vi.fn(async (permission: Permission) => {
      if (!can(session.user.role as Role, permission)) redirect("/continue");
      return session.user;
    }),
    getStaffFacultyIds: vi.fn(async () => session.faculties),
  };
});
vi.mock("@/server/admin/resolve-faculty", () => ({ findAdminFaculty: vi.fn(async (slug: string) => ({ id: `f-${slug}`, slug })) }));
vi.mock("@/actions/admin/revalidate", () => ({ contentChanged: vi.fn() }));
vi.mock("@/server/admin/exams", () => ({ createExam: vi.fn(), updateExam: vi.fn(), deleteExam: vi.fn(), findExamByKey: vi.fn() }));

const { createExamAction, deleteExamAction } = await import("@/actions/admin/exams");
const exams = vi.mocked(await import("@/server/admin/exams"));
const { contentChanged } = vi.mocked(await import("@/actions/admin/revalidate"));

const fields = { moduleId: "m1", kind: "EXTERNAT" as const, examYear: 2024, period: "P1" as const, isFreeSample: false };

beforeEach(() => {
  session.user = { id: "s1", role: "SUB_ADMIN" };
  session.faculties = ["f-oran"];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("createExamAction", () => {
  it("a sub admin creates an exam in their faculty, students' caches are refreshed", async () => {
    exams.createExam.mockResolvedValueOnce({ ok: true, id: "e1" });
    const result = await createExamAction({ faculty: "oran", ...fields });
    expect(exams.createExam).toHaveBeenCalledWith(session.user, "f-oran", fields);
    expect(contentChanged).toHaveBeenCalledWith("f-oran");
    expect(result).toEqual({ success: true, data: { ok: true, id: "e1" } });
  });

  it("an exam that exists already comes back with its id, nothing refreshed", async () => {
    exams.createExam.mockResolvedValueOnce({ ok: false, existingId: "e0" });
    const result = await createExamAction({ faculty: "oran", ...fields });
    expect(result).toEqual({ success: true, data: { ok: false, existingId: "e0" } });
    expect(contentChanged).not.toHaveBeenCalled();
  });

  it("a faculty the sub admin isn't assigned to is refused", async () => {
    const result = await createExamAction({ faculty: "alger", ...fields });
    expect(result).toEqual({ success: false, error: "Tu n'as pas accès à cette faculté." });
    expect(exams.createExam).not.toHaveBeenCalled();
  });

  it("a student is sent home", async () => {
    session.user = { id: "u1", role: "USER" };
    await expect(createExamAction({ faculty: "oran", ...fields })).rejects.toThrow(redirectError("/continue"));
    expect(exams.createExam).not.toHaveBeenCalled();
  });

  it("invalid fields never reach the service", async () => {
    const result = await createExamAction({ faculty: "oran", ...fields, moduleId: "" });
    expect(result).toMatchObject({ success: false, fieldErrors: { moduleId: ["Choisis un module."] } });
    expect(exams.createExam).not.toHaveBeenCalled();
  });
});

describe("deleteExamAction", () => {
  it("shows the service's refusal for someone else's exam", async () => {
    exams.deleteExam.mockRejectedValueOnce(new AdminError("Tu ne peux modifier que les examens que tu as créés."));
    const result = await deleteExamAction({ faculty: "oran", id: "e1" });
    expect(result).toEqual({ success: false, error: "Tu ne peux modifier que les examens que tu as créés." });
    expect(contentChanged).not.toHaveBeenCalled();
  });
});
