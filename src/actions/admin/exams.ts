"use server";

import { adminAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import {
  createExamSchema,
  deleteExamSchema,
  findExamSchema,
  publishExamDraftsSchema,
  updateExamSchema,
} from "@/lib/validations/admin/exams";
import { createExam, deleteExam, findExamByKey, publishExamDrafts, updateExam } from "@/server/admin/exams";

export const createExamAction = adminAction("structure.manage", createExamSchema, async (input, user) => {
  const result = await createExam(user.id, input);
  if (result.ok) await contentChanged();
  return result;
});

export const updateExamAction = adminAction("structure.manage", updateExamSchema, async (input, user) => {
  const result = await updateExam(user.id, input.id, input.values, input.expected);
  if (result.ok) await contentChanged();
  return result;
});

export const deleteExamAction = adminAction("structure.manage", deleteExamSchema, async (input, user) => {
  const result = await deleteExam(user.id, input.id);
  if (result.ok) await contentChanged();
  return result;
});

/** Live "Cet examen existe déjà" check of the form. */
export const findExamAction = adminAction("structure.manage", findExamSchema, async ({ exceptId, ...key }) => {
  return { existingId: await findExamByKey(key, exceptId) };
});

export const publishExamDraftsAction = adminAction("question.publish", publishExamDraftsSchema, async (input, user) => {
  const result = await publishExamDrafts(user.id, input.id, input.expectedCount);
  await contentChanged();
  return result;
});
