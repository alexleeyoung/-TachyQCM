"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { AdminError, type ActionResult } from "@/lib/admin/action-result";
import { MAX_IMPORT_BYTES } from "@/lib/admin/import/parse";
import { IMPORT_FILE_NAME_MAX, checkImportSchema, commitImportSchema, undoImportSchema } from "@/lib/validations/admin/import";
import { can } from "@/lib/permissions";
import { getStaffFacultyIds, requirePermission } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { checkImportRows, commitImport, previewImport, undoImport } from "@/server/admin/import";
import { findAdminFaculty } from "@/server/admin/resolve-faculty";
import { assertStaffFaculty } from "@/server/staff-faculties";
import type { ImportFilePreview } from "@/types/admin-import";

// Bulk import (admin part 8), inside the faculty of the URL. Admins and, as drafts only,
// sub admins in their assigned faculties (`question.importOwn`, workspace part 4).

const IMPORT_LIMIT_REACHED = "10 imports par jour au plus : réessaie demain.";

/**
 * Step ② → ③: the file, so FormData (`faculty`, `examId`, `file`). Nothing is saved; the
 * preview comes back with every row checked.
 */
export async function previewImportAction(formData: FormData): Promise<ActionResult<ImportFilePreview>> {
  const user = await requirePermission("question.importOwn");
  const slug = formData.get("faculty");
  const examId = formData.get("examId");
  const file = formData.get("file");
  if (typeof examId !== "string" || examId === "") return { success: false, error: "Choisis d'abord l'examen." };
  if (!(file instanceof File) || file.size === 0) return { success: false, error: "Choisis un fichier .xlsx ou .csv." };
  if (file.size > MAX_IMPORT_BYTES) return { success: false, error: "Fichier trop lourd : 2 Mo au plus." };
  try {
    const faculty = await findAdminFaculty(typeof slug === "string" ? slug : "");
    await assertStaffFaculty(user, faculty.id, (u) => getStaffFacultyIds(u.id, u.role));
    const name = (file.name || "import").slice(0, IMPORT_FILE_NAME_MAX);
    const result = await previewImport(faculty.id, examId, name, new Uint8Array(await file.arrayBuffer()));
    return result.ok ? { success: true, data: result.preview } : { success: false, error: result.error };
  } catch (error) {
    if (error instanceof AdminError) return { success: false, error: error.message };
    console.error("[admin] import preview failed", error);
    return { success: false, error: "La lecture du fichier a échoué. Réessaie." };
  }
}

/** Rows checked again after a fix, an exclusion or a new course. */
export const checkImportRowsAction = facultyAction("question.importOwn", checkImportSchema, async (input, _user, faculty) => {
  return checkImportRows(faculty.id, input.examId, input.rows);
});

export const commitImportAction = facultyAction("question.importOwn", commitImportSchema, async (input, user, faculty) => {
  // Sub admins: 10 saved imports a day (admins aren't limited)
  if (!can(user.role, "question.import") && !(await rateLimit("import", user.id))) throw new AdminError(IMPORT_LIMIT_REACHED);
  const result = await commitImport(user, faculty.id, input);
  if (result.published) contentChanged(faculty.id);
  else refresh();
  return result;
});

export const undoImportAction = facultyAction("question.importOwn", undoImportSchema, async (input, user, faculty) => {
  const result = await undoImport(user, faculty.id, input.id);
  if (result.wasPublished) contentChanged(faculty.id);
  else refresh();
  return result;
});
