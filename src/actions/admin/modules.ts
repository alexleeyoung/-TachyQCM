"use server";

import { adminAction } from "@/actions/admin/action";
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

// Modules -----------------------------------------------------

export const createModuleAction = adminAction("structure.manage", createModuleSchema, async (input, user) => {
  const created = await createModule(user.id, input.facultyYearId, input.name);
  await contentChanged();
  return created;
});

export const renameModuleAction = adminAction("structure.manage", renameSchema, async (input, user) => {
  await renameModule(user.id, input.id, input.name, input.expectedName);
  await contentChanged();
});

export const deleteModuleAction = adminAction("structure.manage", idSchema, async (input, user) => {
  const result = await deleteModule(user.id, input.id);
  if (result.ok) await contentChanged();
  return result;
});

export const moveModuleAction = adminAction("structure.manage", moveSchema, async (input, user) => {
  await moveModule(user.id, input.id, input.direction);
  await contentChanged();
});

// Courses -----------------------------------------------------

export const createCoursesAction = adminAction("structure.manage", createCoursesSchema, async (input, user) => {
  const created = await createCourses(user.id, input.moduleId, input.names);
  await contentChanged();
  return created;
});

export const renameCourseAction = adminAction("structure.manage", renameCourseSchema, async (input, user) => {
  await renameCourse(user.id, input.id, input.name, input.expectedName);
  await contentChanged();
});

export const deleteCourseAction = adminAction("structure.manage", idSchema, async (input, user) => {
  const result = await deleteCourse(user.id, input.id);
  if (result.ok) await contentChanged();
  return result;
});

export const moveCourseAction = adminAction("structure.manage", moveSchema, async (input, user) => {
  await moveCourse(user.id, input.id, input.direction);
  await contentChanged();
});

export const mergeCoursesAction = adminAction("structure.manage", mergeCoursesSchema, async (input, user) => {
  const moved = await mergeCourses(user.id, input.sourceId, input.targetId);
  await contentChanged();
  return moved;
});

export const moveCourseToModuleAction = adminAction("structure.manage", moveCourseToModuleSchema, async (input, user) => {
  await moveCourseToModule(user.id, input.id, input.moduleId);
  await contentChanged();
});
