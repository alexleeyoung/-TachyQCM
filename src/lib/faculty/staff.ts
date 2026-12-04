// Which faculties a staff member works on (decision F4) and where a refused one goes.
// Pure: the database part is in src/server/staff-faculties.ts, the session part in src/server/auth.ts.

import type { Role } from "@/lib/auth/devices";
import { ADMIN_HOME, EDITOR_HOME, homeFor } from "@/lib/auth/routes";
import { can, type Permission } from "@/lib/permissions";

/**
 * Admins work on every faculty; sub admins on their `StaffFaculty` rows only (assignments
 * of faculties that no longer exist are dropped); students on none.
 */
export function shapeStaffFacultyIds(role: Role, allFacultyIds: string[], assignedFacultyIds: string[]): string[] {
  if (role === "ADMIN") return [...allFacultyIds];
  if (role === "SUB_ADMIN") {
    const assigned = new Set(assignedFacultyIds);
    return allFacultyIds.filter((id) => assigned.has(id));
  }
  return [];
}

/**
 * `requireFacultyAccess`: null when the role has the permission AND works on the faculty;
 * else where to send them: a sub admin to their workspace, an admin to the faculty cards,
 * a student to their own home.
 */
export function facultyAccessRedirect(
  role: Role,
  permission: Permission,
  facultyId: string,
  staffFacultyIds: string[],
  lastFacultySlug?: string | null,
): string | null {
  if (can(role, permission) && staffFacultyIds.includes(facultyId)) return null;
  if (role === "SUB_ADMIN") return EDITOR_HOME;
  if (role === "ADMIN") return ADMIN_HOME;
  return homeFor(role, lastFacultySlug);
}

export type EditorHomeTarget = { kind: "none" } | { kind: "faculty"; slug: string } | { kind: "cards" };

/** `/redaction`: no faculty → a message (E3), one → straight to it (E2), several → the cards. */
export function editorHomeTarget(faculties: { slug: string }[]): EditorHomeTarget {
  if (faculties.length === 0) return { kind: "none" };
  if (faculties.length === 1) return { kind: "faculty", slug: faculties[0].slug };
  return { kind: "cards" };
}
