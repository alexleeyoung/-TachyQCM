"use server";

import { refresh, updateTag } from "next/cache";

import { adminAction } from "@/actions/admin/action";
import { moveSchema, setStudyYearActiveSchema, updateStudyYearSchema } from "@/lib/validations/admin/structure";
import { moveStudyYear, setStudyYearActive, updateStudyYear } from "@/server/admin/structure";
import { getDefaultFaculty } from "@/server/faculties";
import { STRUCTURE_CACHE_TAG } from "@/server/structure";

/** Students see the change at once (sidebar, catalogs), and so does this admin page. */
function changed(): void {
  updateTag(STRUCTURE_CACHE_TAG);
  refresh();
}

// Study years (TODO(faculty-4): the faculty comes from the admin URL) -----

export const updateStudyYearAction = adminAction("structure.manage", updateStudyYearSchema, async (input, user) => {
  const faculty = await getDefaultFaculty();
  await updateStudyYear(user.id, faculty.id, input.id, input.values, input.expected);
  changed();
});

export const setStudyYearActiveAction = adminAction("structure.manage", setStudyYearActiveSchema, async (input, user) => {
  const faculty = await getDefaultFaculty();
  await setStudyYearActive(user.id, faculty.id, input.id, input.isActive);
  changed();
});

export const moveStudyYearAction = adminAction("structure.manage", moveSchema, async (input, user) => {
  await moveStudyYear(user.id, input.id, input.direction);
  changed();
});
