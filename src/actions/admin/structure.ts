"use server";

import { adminAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { moveSchema, setStudyYearActiveSchema, updateStudyYearSchema } from "@/lib/validations/admin/structure";
import { moveStudyYear, setStudyYearActive, updateStudyYear } from "@/server/admin/structure";
import { getAdminFaculty } from "@/server/faculties";

// Study years (TODO(faculty-4): the faculty comes from the admin URL) -----

export const updateStudyYearAction = adminAction("structure.manage", updateStudyYearSchema, async (input, user) => {
  const faculty = await getAdminFaculty();
  await updateStudyYear(user.id, faculty.id, input.id, input.values, input.expected);
  await contentChanged({ faculties: true });
});

export const setStudyYearActiveAction = adminAction("structure.manage", setStudyYearActiveSchema, async (input, user) => {
  const faculty = await getAdminFaculty();
  await setStudyYearActive(user.id, faculty.id, input.id, input.isActive);
  await contentChanged({ faculties: true });
});

export const moveStudyYearAction = adminAction("structure.manage", moveSchema, async (input, user) => {
  await moveStudyYear(user.id, input.id, input.direction);
  await contentChanged({ faculties: true });
});
