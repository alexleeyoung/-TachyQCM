"use client";

import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { FACULTIES_TABS, type FacultiesTab } from "@/lib/admin/structure-tabs";

const LABELS: Record<FacultiesTab, string> = {
  faculties: "Facultés",
  levels: "Niveaux",
};

/** Tabs of `/admin/faculties`, kept in the URL (`?tab=levels`). */
export function FacultiesTabs({ tab, children }: { tab: FacultiesTab; children: React.ReactNode }) {
  return (
    <UrlTabs tabs={FACULTIES_TABS} labels={LABELS} defaultTab="faculties" tab={tab}>
      {children}
    </UrlTabs>
  );
}
