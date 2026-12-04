import { first, oneOf, type Params } from "@/lib/sessions/url";

// The "Sources" tab is gone: an exam's city is its faculty (faculty spaces).
export const STRUCTURE_TABS = ["years", "modules"] as const;
export type StructureTab = (typeof STRUCTURE_TABS)[number];

export function structureTabFromParams(params: Params): StructureTab {
  return oneOf(STRUCTURE_TABS, [first(params.tab) ?? ""])[0] ?? "years";
}

/** `/admin/faculties`: the faculty list (part 4.2) and the global levels. */
export const FACULTIES_TABS = ["faculties", "levels"] as const;
export type FacultiesTab = (typeof FACULTIES_TABS)[number];

export function facultiesTabFromParams(params: Params): FacultiesTab {
  return oneOf(FACULTIES_TABS, [first(params.tab) ?? ""])[0] ?? "faculties";
}
