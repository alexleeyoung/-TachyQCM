import "server-only";

import { refresh, updateTag } from "next/cache";

import { FACULTIES_CACHE_TAG, getAdminFaculty } from "@/server/faculties";
import { structureTag } from "@/server/structure";

/**
 * After an admin content change: students of THIS faculty see it at once (sidebar,
 * catalogs, landing), other faculties keep their cache, and the admin page refreshes.
 * `faculties`: the change also touches the faculty list or its years (prices, active).
 * TODO(faculty-4): the faculty comes from the admin URL instead of getAdminFaculty.
 */
export async function contentChanged(options: { faculties?: boolean } = {}): Promise<void> {
  const faculty = await getAdminFaculty();
  updateTag(structureTag(faculty.id));
  if (options.faculties) updateTag(FACULTIES_CACHE_TAG);
  refresh();
}
