"use server";

import { adminAction, facultyAction } from "@/actions/admin/action";
import { contentChanged, everyFacultyChanged } from "@/actions/admin/revalidate";
import {
  facultyYearIdSchema,
  moveSchema,
  openFacultyYearSchema,
  setFacultyYearActiveSchema,
  updateFacultyYearSchema,
  updateLevelSchema,
} from "@/lib/validations/admin/structure";
import {
  deleteFacultyYear,
  moveStudyYear,
  openFacultyYear,
  setFacultyYearActive,
  updateFacultyYear,
  updateLevel,
} from "@/server/admin/faculties";
import { getAllFaculties } from "@/server/faculties";

// Faculty years ("Années" tab of /admin/<slug>/structure) -----------------
// Prices and open levels show on the picker and landings: the faculties tag expires too.

export const openFacultyYearAction = facultyAction("structure.manage", openFacultyYearSchema, async (input, user, faculty) => {
  const created = await openFacultyYear(user.id, faculty.id, input.studyYearId, input.values);
  contentChanged(faculty.id, { faculties: true });
  return created;
});

export const updateFacultyYearAction = facultyAction("structure.manage", updateFacultyYearSchema, async (input, user, faculty) => {
  await updateFacultyYear(user.id, faculty.id, input.id, input.values, input.expected);
  contentChanged(faculty.id, { faculties: true });
});

export const setFacultyYearActiveAction = facultyAction("structure.manage", setFacultyYearActiveSchema, async (input, user, faculty) => {
  await setFacultyYearActive(user.id, faculty.id, input.id, input.isActive);
  contentChanged(faculty.id, { faculties: true });
});

export const deleteFacultyYearAction = facultyAction("structure.manage", facultyYearIdSchema, async (input, user, faculty) => {
  const result = await deleteFacultyYear(user.id, faculty.id, input.id);
  if (result.ok) contentChanged(faculty.id, { faculties: true });
  return result;
});

// Levels ("Niveaux" tab of /admin/faculties, shared by every faculty) -----

async function levelsChanged() {
  everyFacultyChanged((await getAllFaculties()).map((f) => f.id));
}

export const updateLevelAction = adminAction("faculties.manage", updateLevelSchema, async (input, user) => {
  await updateLevel(user.id, input.id, input.values, input.expected);
  await levelsChanged();
});

export const moveLevelAction = adminAction("faculties.manage", moveSchema, async (input, user) => {
  await moveStudyYear(user.id, input.id, input.direction);
  await levelsChanged();
});
