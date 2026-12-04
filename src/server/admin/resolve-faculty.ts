import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { AdminError } from "@/lib/admin/action-result";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { getFacultyBySlug, type FacultySummary } from "@/server/faculties";

/** `/admin/<slug>/…`: the faculty, hidden ones included (admins prepare them), or the 404 page. Once per request. */
export const resolveAdminFaculty = cache(async (slug: string): Promise<FacultySummary> => {
  const faculty = isValidFacultySlug(slug) ? await getFacultyBySlug(slug) : null;
  if (!faculty) notFound();
  return faculty;
});

/** Same for Server Actions: refused with a message instead of a 404. */
export async function findAdminFaculty(slug: string): Promise<FacultySummary> {
  const faculty = isValidFacultySlug(slug) ? await getFacultyBySlug(slug) : null;
  if (!faculty) throw new AdminError("Cette faculté n'existe plus.");
  return faculty;
}
