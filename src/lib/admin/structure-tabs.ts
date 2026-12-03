import type { TableConfig } from "@/lib/admin/table-url";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { SOURCE_KINDS } from "@/lib/sessions/filters";

export const STRUCTURE_TABS = ["years", "modules", "sources"] as const;
export type StructureTab = (typeof STRUCTURE_TABS)[number];

export function structureTabFromParams(params: Params): StructureTab {
  return oneOf(STRUCTURE_TABS, [first(params.tab) ?? ""])[0] ?? "years";
}

export const SOURCE_SORTS = ["order", "name", "exams"] as const;
export type SourceSort = (typeof SOURCE_SORTS)[number];
export type SourceFilter = "kind";

export const SOURCE_TABLE: TableConfig<SourceSort, SourceFilter> = {
  sorts: SOURCE_SORTS,
  defaultSort: "order",
  filters: { kind: SOURCE_KINDS },
};
