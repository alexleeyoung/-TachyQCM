"use server";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import {
  createExamSchema,
  deleteExamSchema,
  findExamSchema,
  publishExamDraftsSchema,
  updateExamSchema,
} from "@/lib/validations/admin/exams";
import { createExam, deleteExam, findExamByKey, publishExamDrafts, updateExam } from "@/server/admin/exams";

// Every action works in the faculty of the admin URL: an exam or module of another
// faculty is refused ("Introuvable dans cette faculté").

export const createExamAction = facultyAction("structure.manage", createExamSchema, async (input, user, faculty) => {
  const result = await createExam(user.id, faculty.id, input);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

export const updateExamAction = facultyAction("structure.manage", updateExamSchema, async (input, user, faculty) => {
  const result = await updateExam(user.id, faculty.id, input.id, input.values, input.expected);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

export const deleteExamAction = facultyAction("structure.manage", deleteExamSchema, async (input, user, faculty) => {
  const result = await deleteExam(user.id, faculty.id, input.id);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

/** Live "Cet examen existe déjà" check of the form. */
export const findExamAction = facultyAction("structure.manage", findExamSchema, async ({ exceptId, ...key }, _user, faculty) => {
  return { existingId: await findExamByKey(faculty.id, key, exceptId) };
});

export const publishExamDraftsAction = facultyAction("question.publish", publishExamDraftsSchema, async (input, user, faculty) => {
  const result = await publishExamDrafts(user.id, faculty.id, input.id, input.expectedCount);
  contentChanged(faculty.id);
  return result;
});
