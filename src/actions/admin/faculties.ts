"use server";

import { refresh, updateTag } from "next/cache";

import { adminAction, facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { AdminError, type ActionResult } from "@/lib/admin/action-result";
import {
  assignStaffSchema,
  copyStructureSchema,
  createFacultySchema,
  facultyAvailabilitySchema,
  facultyIdSchema,
  moveFacultySchema,
  notifyInterestsSchema,
  setFacultyActiveSchema,
  unassignStaffSchema,
  updateFacultySchema,
} from "@/lib/validations/admin/faculties";
import { copyStructure, listCopySources, planCopyStructure } from "@/server/admin/copy-structure";
import {
  assignStaff,
  checkFacultyAvailability,
  createFaculty,
  deleteFaculty,
  exportFacultyInterests,
  moveFaculty,
  notifyFacultyInterests,
  removeFacultyEmblem,
  setFacultyActive,
  setFacultyEmblem,
  unassignStaff,
  updateFaculty,
} from "@/server/admin/faculties";
import { requirePermission } from "@/server/auth";
import { FACULTIES_CACHE_TAG } from "@/server/faculties";
import { acquireLock } from "@/server/rate-limit";
import { structureTag } from "@/server/structure";

// Every faculty change shows on the picker, landings, sitemap and admin cards: the
// faculties tag expires, and the faculty's own structure entries (landing numbers).

function facultyChanged(facultyId: string): void {
  updateTag(FACULTIES_CACHE_TAG);
  updateTag(structureTag(facultyId));
  refresh();
}

export const createFacultyAction = adminAction("faculties.manage", createFacultySchema, async (input, user) => {
  const created = await createFaculty(user.id, input);
  facultyChanged(created.id);
  return created;
});

export const updateFacultyAction = adminAction("faculties.manage", updateFacultySchema, async (input, user) => {
  const updated = await updateFaculty(user.id, input.id, input.values, input.expected);
  facultyChanged(input.id);
  return updated;
});

export const setFacultyActiveAction = adminAction("faculties.manage", setFacultyActiveSchema, async (input, user) => {
  await setFacultyActive(user.id, input.id, input.isActive);
  facultyChanged(input.id);
});

export const moveFacultyAction = adminAction("faculties.manage", moveFacultySchema, async (input, user) => {
  await moveFaculty(user.id, input.id, input.direction);
  updateTag(FACULTIES_CACHE_TAG);
  refresh();
});

export const deleteFacultyAction = adminAction("faculties.manage", facultyIdSchema, async (input, user) => {
  const result = await deleteFaculty(user.id, input.id);
  if (result.ok) facultyChanged(input.id);
  return result;
});

export const checkFacultyAvailabilityAction = adminAction("faculties.manage", facultyAvailabilitySchema, (input) =>
  checkFacultyAvailability(input),
);

// Emblem: a file, so FormData (not the JSON-ish `adminAction` input) --------

export async function setFacultyEmblemAction(formData: FormData): Promise<ActionResult<{ emblemKey: string }>> {
  const user = await requirePermission("faculties.manage");
  const id = formData.get("id");
  const file = formData.get("emblem");
  if (typeof id !== "string" || !id || id.length > 40) return { success: false, error: "Faculté introuvable." };
  if (!(file instanceof File) || file.size === 0) return { success: false, error: "Choisis une image." };
  try {
    const result = await setFacultyEmblem(user.id, id, new Uint8Array(await file.arrayBuffer()));
    if (!result.ok) return { success: false, error: result.error };
    facultyChanged(id);
    return { success: true, data: { emblemKey: result.emblemKey } };
  } catch (error) {
    if (error instanceof AdminError) return { success: false, error: error.message };
    console.error("[admin] emblem upload failed", error);
    return { success: false, error: "L'envoi de l'image a échoué. Réessaie." };
  }
}

export const removeFacultyEmblemAction = adminAction("faculties.manage", facultyIdSchema, async (input, user) => {
  await removeFacultyEmblem(user.id, input.id);
  facultyChanged(input.id);
});

// Team (E1) ---------------------------------------------------------------

// No cache tag: assignments are read per request (getStaffFacultyIds)
export const assignStaffAction = adminAction("faculties.manage", assignStaffSchema, async (input, user) => {
  const result = await assignStaff(user.id, input.id, input.email);
  refresh();
  return result;
});

export const unassignStaffAction = adminAction("faculties.manage", unassignStaffSchema, async (input, user) => {
  await unassignStaff(user.id, input.id, input.userId);
  refresh();
});

// Interested people -------------------------------------------------------

export const exportFacultyInterestsAction = adminAction("faculties.manage", facultyIdSchema, (input) =>
  exportFacultyInterests(input.id),
);

/** One run at a time per admin (a lock), and each call stops after ~40 s: the client calls again for the rest. */
export const notifyFacultyInterestsAction = adminAction("faculties.manage", notifyInterestsSchema, async (input, user) => {
  const release = await acquireLock(`faculty-notify:${user.id}`, 90);
  if (!release) throw new AdminError("Un envoi est déjà en cours. Attends qu'il se termine.");
  try {
    const result = await notifyFacultyInterests(user.id, input.id, { expectedPending: input.expectedPending });
    refresh();
    return result;
  } finally {
    await release();
  }
});

// Copy structure (target = the faculty of the URL) -----------------------

export const listCopySourcesAction = facultyAction("faculties.manage", facultyIdSchema.partial(), (_input, _user, faculty) =>
  listCopySources(faculty.id),
);

export const planCopyStructureAction = facultyAction("faculties.manage", copyStructureSchema, (input, _user, faculty) =>
  planCopyStructure(faculty.id, input.sourceFacultyId, input.studyYearIds),
);

export const copyStructureAction = facultyAction("faculties.manage", copyStructureSchema, async (input, user, faculty) => {
  const result = await copyStructure(user.id, faculty.id, input.sourceFacultyId, input.studyYearIds);
  if (result.modules + result.courses > 0) contentChanged(faculty.id, { faculties: true });
  return result;
});
