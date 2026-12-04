import "server-only";

import { AdminError } from "@/lib/admin/action-result";
import type { Role } from "@/lib/auth/devices";
import { shapeStaffFacultyIds } from "@/lib/faculty/staff";
import { prisma } from "@/lib/prisma";

// The assignments (decision F4) without Next: importable from the check scripts.
// `getStaffFacultyIds` in auth.ts wraps it in React `cache` for one load per request.

/** Message of a staff action on a faculty the user doesn't work on. */
export const NOT_YOUR_FACULTY = "Tu n'as pas accès à cette faculté.";

/** Faculty ids this user works on, hidden faculties included (admins prepare them). No query for students. */
export async function loadStaffFacultyIds(user: { id: string; role: Role }): Promise<string[]> {
  if (user.role === "USER") return [];
  const [faculties, assigned] = await Promise.all([
    prisma.faculty.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } }),
    user.role === "SUB_ADMIN"
      ? prisma.staffFaculty.findMany({ where: { userId: user.id }, select: { facultyId: true } })
      : Promise.resolve([]),
  ]);
  return shapeStaffFacultyIds(
    user.role,
    faculties.map((f) => f.id),
    assigned.map((a) => a.facultyId),
  );
}

/**
 * Every staff service that works inside a faculty calls this before reading or writing:
 * an assignment removed meanwhile (E4) is refused on the next request.
 */
export async function assertStaffFaculty(
  user: { id: string; role: Role },
  facultyId: string,
  load: (user: { id: string; role: Role }) => Promise<string[]> = loadStaffFacultyIds,
): Promise<void> {
  if (user.role === "ADMIN") return;
  if (!(await load(user)).includes(facultyId)) throw new AdminError(NOT_YOUR_FACULTY);
}
