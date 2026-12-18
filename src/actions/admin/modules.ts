"use server";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { moveSchema } from "@/lib/validations/admin/structure";
import {
  createCoursesSchema,
  createModuleSchema,
  idSchema,
  mergeCoursesSchema,
  moveCourseToModuleSchema,
  renameCourseSchema,
  renameSchema,
} from "@/lib/validations/admin/modules";
import {
  createCourses,
  createModule,
  deleteCourse,
  deleteModule,
  mergeCourses,
  moveCourse,
  moveCourseToModule,
  moveModule,
  renameCourse,
  renameModule,
} from "@/server/admin/modules";

// Every action works in the faculty of the admin URL (`faculty` slug next to the input).

// Modules -----------------------------------------------------

export const createModuleAction = facultyAction("structure.manage", createModuleSchema, async (input, user, faculty) => {
  const created = await createModule(user.id, faculty.id, input.facultyYearId, input.name);
  contentChanged(faculty.id);
  return created;
});

export const renameModuleAction = facultyAction("structure.manage", renameSchema, async (input, user, faculty) => {
  await renameModule(user.id, faculty.id, input.id, input.name, input.expectedName);
  contentChanged(faculty.id);
});

export const deleteModuleAction = facultyAction("structure.manage", idSchema, async (input, user, faculty) => {
  const result = await deleteModule(user.id, faculty.id, input.id);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

export const moveModuleAction = facultyAction("structure.manage", moveSchema, async (input, user, faculty) => {
  await moveModule(user.id, faculty.id, input.id, input.direction);
  contentChanged(faculty.id);
});

// Courses -----------------------------------------------------

/** Sub admins too: a missing course never stops the typing (direct publish, D2). */
export const createCoursesAction = facultyAction("course.create", createCoursesSchema, async (input, user, faculty) => {
  const created = await createCourses(user.id, faculty.id, input.moduleId, input.names);
  contentChanged(faculty.id);
  return created;
});

export const renameCourseAction = facultyAction("structure.manage", renameCourseSchema, async (input, user, faculty) => {
  await renameCourse(user.id, faculty.id, input.id, input.name, input.expectedName);
  contentChanged(faculty.id);
});

export const deleteCourseAction = facultyAction("structure.manage", idSchema, async (input, user, faculty) => {
  const result = await deleteCourse(user.id, faculty.id, input.id);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

export const moveCourseAction = facultyAction("structure.manage", moveSchema, async (input, user, faculty) => {
  await moveCourse(user.id, faculty.id, input.id, input.direction);
  contentChanged(faculty.id);
});

export const mergeCoursesAction = facultyAction("structure.manage", mergeCoursesSchema, async (input, user, faculty) => {
  const moved = await mergeCourses(user.id, faculty.id, input.sourceId, input.targetId);
  contentChanged(faculty.id);
  return moved;
});

export const moveCourseToModuleAction = facultyAction("structure.manage", moveCourseToModuleSchema, async (input, user, faculty) => {
  await moveCourseToModule(user.id, faculty.id, input.id, input.moduleId);
  contentChanged(faculty.id);
});
