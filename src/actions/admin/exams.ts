"use server";

import { refresh, updateTag } from "next/cache";

import { adminAction } from "@/actions/admin/action";
import {
  createExamSchema,
  deleteExamSchema,
  findExamSchema,
  publishExamDraftsSchema,
  updateExamSchema,
} from "@/lib/validations/admin/exams";
import { createExam, deleteExam, findExamByKey, publishExamDrafts, updateExam } from "@/server/admin/exams";
import { STRUCTURE_CACHE_TAG } from "@/server/structure";

/** The student exam catalog is cached: students see the change at once, and so does this admin page. */
function changed(): void {
  updateTag(STRUCTURE_CACHE_TAG);
  refresh();
}

export const createExamAction = adminAction("structure.manage", createExamSchema, async (input, user) => {
  const result = await createExam(user.id, input);
  if (result.ok) changed();
  return result;
});

export const updateExamAction = adminAction("structure.manage", updateExamSchema, async (input, user) => {
  const result = await updateExam(user.id, input.id, input.values, input.expected);
  if (result.ok) changed();
  return result;
});

export const deleteExamAction = adminAction("structure.manage", deleteExamSchema, async (input, user) => {
  const result = await deleteExam(user.id, input.id);
  if (result.ok) changed();
  return result;
});

/** Live "Cet examen existe déjà" check of the form. */
export const findExamAction = adminAction("structure.manage", findExamSchema, async ({ exceptId, ...key }) => {
  return { existingId: await findExamByKey(key, exceptId) };
});

export const publishExamDraftsAction = adminAction("question.publish", publishExamDraftsSchema, async (input, user) => {
  const result = await publishExamDrafts(user.id, input.id, input.expectedCount);
  changed();
  return result;
});
