import type { PageWindow } from "@/lib/admin/table-url";
import type { SourceKind } from "@/lib/sessions/filters";

export interface AdminStudyYear {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  priceDzd: number;
  unlocksAllYears: boolean;
  isActive: boolean;
  modulesCount: number;
  /** Distinct users with a subscription running now (started, not expired). */
  activeSubscribers: number;
}

export interface AdminSource {
  id: string;
  name: string;
  kind: SourceKind;
  sortOrder: number;
  examsCount: number;
}

export interface AdminSourcePage {
  rows: AdminSource[];
  total: number;
  /** Sources per kind, whatever the filters (counts of the kind filter). */
  kindCounts: Record<SourceKind, number>;
  window: PageWindow;
}
