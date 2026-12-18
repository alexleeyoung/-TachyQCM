"use server";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import {
  createExamSchema,
  deleteExamSchema,
  findExamSchema,
  updateExamSchema,
} from "@/lib/validations/admin/exams";
import { createExam, deleteExam, findExamByKey, updateExam } from "@/server/admin/exams";

// Every action works in the faculty of the admin URL: an exam or module of another
// faculty is refused ("Introuvable dans cette faculté"). Sub admins create exams in their
// assigned faculties and edit / delete only the ones they created (service).

export const createExamAction = facultyAction("exam.manage", createExamSchema, async (input, user, faculty) => {
  const result = await createExam(user, faculty.id, input);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

export const updateExamAction = facultyAction("exam.manage", updateExamSchema, async (input, user, faculty) => {
  const result = await updateExam(user, faculty.id, input.id, input.values, input.expected);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

export const deleteExamAction = facultyAction("exam.manage", deleteExamSchema, async (input, user, faculty) => {
  const result = await deleteExam(user, faculty.id, input.id);
  if (result.ok) contentChanged(faculty.id);
  return result;
});

/** Live "Cet examen existe déjà" check of the form. */
export const findExamAction = facultyAction("exam.manage", findExamSchema, async ({ exceptId, ...key }, _user, faculty) => {
  return { existingId: await findExamByKey(faculty.id, key, exceptId) };
});
