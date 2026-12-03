"use server";

import { refresh, updateTag } from "next/cache";

import { adminAction } from "@/actions/admin/action";
import {
  createSourceSchema,
  deleteSourceSchema,
  moveSchema,
  setStudyYearActiveSchema,
  updateSourceSchema,
  updateStudyYearSchema,
} from "@/lib/validations/admin/structure";
import {
  createSource,
  deleteSource,
  moveSource,
  moveStudyYear,
  setStudyYearActive,
  updateSource,
  updateStudyYear,
} from "@/server/admin/structure";
import { STRUCTURE_CACHE_TAG } from "@/server/structure";

/** Students see the change at once (sidebar, catalogs), and so does this admin page. */
function changed(): void {
  updateTag(STRUCTURE_CACHE_TAG);
  refresh();
}

// Study years -------------------------------------------------

export const updateStudyYearAction = adminAction("structure.manage", updateStudyYearSchema, async (input, user) => {
  await updateStudyYear(user.id, input.id, input.values, input.expected);
  changed();
});

export const setStudyYearActiveAction = adminAction("structure.manage", setStudyYearActiveSchema, async (input, user) => {
  await setStudyYearActive(user.id, input.id, input.isActive);
  changed();
});

export const moveStudyYearAction = adminAction("structure.manage", moveSchema, async (input, user) => {
  await moveStudyYear(user.id, input.id, input.direction);
  changed();
});

// Sources -----------------------------------------------------

export const createSourceAction = adminAction("structure.manage", createSourceSchema, async (input, user) => {
  const created = await createSource(user.id, input);
  changed();
  return created;
});

export const updateSourceAction = adminAction("structure.manage", updateSourceSchema, async (input, user) => {
  await updateSource(user.id, input.id, input.values, input.expected);
  changed();
});

export const deleteSourceAction = adminAction("structure.manage", deleteSourceSchema, async (input, user) => {
  const result = await deleteSource(user.id, input.id);
  if (result.ok) changed();
  return result;
});

export const moveSourceAction = adminAction("structure.manage", moveSchema, async (input, user) => {
  await moveSource(user.id, input.id, input.direction);
  changed();
});
