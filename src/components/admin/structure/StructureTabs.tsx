"use client";

import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { STRUCTURE_TABS, type StructureTab } from "@/lib/admin/structure-tabs";

const LABELS: Record<StructureTab, string> = {
  years: "Années",
  modules: "Modules et cours",
};

/** Tabs of a faculty's structure page, kept in the URL (`?tab=modules`). */
export function StructureTabs({ tab, children }: { tab: StructureTab; children: React.ReactNode }) {
  return (
    <UrlTabs tabs={STRUCTURE_TABS} labels={LABELS} defaultTab="years" tab={tab}>
      {children}
    </UrlTabs>
  );
}
