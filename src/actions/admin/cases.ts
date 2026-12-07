"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { AdminError, type ActionResult } from "@/lib/admin/action-result";
import {
  createCaseSchema,
  deleteCaseSchema,
  moveBlockSchema,
  moveInCaseSchema,
  moveToCaseSchema,
  updateCaseSchema,
} from "@/lib/validations/admin/cases";
import { getStaffFacultyIds, requirePermission } from "@/server/auth";
import { createCase, deleteCase, updateCase } from "@/server/admin/cases";
import { uploadContentImage } from "@/server/admin/images";
import { moveBlock, moveInCase, moveQuestionToCase } from "@/server/admin/ordering";
import { findAdminFaculty } from "@/server/admin/resolve-faculty";
import { assertStaffFaculty } from "@/server/staff-faculties";

// Clinical cases, exam order and content images (admin part 6). Every action works in the
// faculty of the URL; a case, exam or question of another faculty is refused.

function afterChange(facultyId: string, touchedPublished: boolean): void {
  if (touchedPublished) contentChanged(facultyId);
  else refresh();
}

export const createCaseAction = facultyAction("question.create", createCaseSchema, async (input, user, faculty) => {
  const created = await createCase(user, faculty.id, input.examId, input.values);
  refresh(); // an empty case is never served to students
  return created;
});

export const updateCaseAction = facultyAction("question.create", updateCaseSchema, async (input, user, faculty) => {
  const result = await updateCase(user, faculty.id, input.id, input.values, input.expected);
  if (result.ok) afterChange(faculty.id, result.touchedPublished);
  return result;
});

export const deleteCaseAction = facultyAction("question.create", deleteCaseSchema, async (input, user, faculty) => {
  const result = await deleteCase(user, faculty.id, input.id);
  refresh(); // only an empty case can be deleted: students never had it
  return result;
});

export const moveBlockAction = facultyAction("question.create", moveBlockSchema, async (input, user, faculty) => {
  const result = await moveBlock(user, faculty.id, input.examId, input.block, input.to);
  afterChange(faculty.id, result.touchedPublished);
  return result;
});

export const moveInCaseAction = facultyAction("question.create", moveInCaseSchema, async (input, user, faculty) => {
  const result = await moveInCase(user, faculty.id, input.caseId, input.questionId, input.to);
  afterChange(faculty.id, result.touchedPublished);
  return result;
});

export const moveToCaseAction = facultyAction("question.create", moveToCaseSchema, async (input, user, faculty) => {
  const result = await moveQuestionToCase(user, faculty.id, input.questionId, input.caseId);
  afterChange(faculty.id, result.touchedPublished);
  return result;
});

/**
 * Image of a question or a case: a file, so FormData (`faculty`, `image`). Returns its
 * public URL; nothing points to it until the form is saved.
 */
export async function uploadContentImageAction(formData: FormData): Promise<ActionResult<{ url: string }>> {
  const user = await requirePermission("question.create");
  const slug = formData.get("faculty");
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) return { success: false, error: "Choisis une image." };
  try {
    const faculty = await findAdminFaculty(typeof slug === "string" ? slug : "");
    await assertStaffFaculty(user, faculty.id, (u) => getStaffFacultyIds(u.id, u.role));
    const result = await uploadContentImage(faculty.id, new Uint8Array(await file.arrayBuffer()));
    if (!result.ok) return { success: false, error: result.error };
    return { success: true, data: { url: result.url } };
  } catch (error) {
    if (error instanceof AdminError) return { success: false, error: error.message };
    console.error("[admin] content image upload failed", error);
    return { success: false, error: "L'envoi de l'image a échoué. Réessaie." };
  }
}
