import { first, oneOf, type Params } from "@/lib/sessions/url";

// The "Sources" tab is gone: an exam's city is its faculty (faculty spaces).
export const STRUCTURE_TABS = ["years", "modules"] as const;
export type StructureTab = (typeof STRUCTURE_TABS)[number];

export function structureTabFromParams(params: Params): StructureTab {
  return oneOf(STRUCTURE_TABS, [first(params.tab) ?? ""])[0] ?? "years";
}
