import "server-only";

import { refresh, updateTag } from "next/cache";

import { FACULTIES_CACHE_TAG } from "@/server/faculties";
import { structureTag } from "@/server/structure";

/**
 * After an admin content change in a faculty: its students see it at once (sidebar,
 * catalogs, landing), other faculties keep their cache, and the admin page refreshes.
 * `faculties`: the change also touches the faculty list or its years (levels, prices, active).
 */
export function contentChanged(facultyId: string, options: { faculties?: boolean } = {}): void {
  updateTag(structureTag(facultyId));
  if (options.faculties) updateTag(FACULTIES_CACHE_TAG);
  refresh();
}

/** After a change shared by every faculty (the global levels): picker, landings and every faculty's structure. */
export function everyFacultyChanged(facultyIds: readonly string[]): void {
  updateTag(FACULTIES_CACHE_TAG);
  for (const id of facultyIds) updateTag(structureTag(id));
  refresh();
}
