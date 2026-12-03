import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { ModulesEditor } from "@/components/admin/structure/ModulesEditor";
import { SourcesTable } from "@/components/admin/structure/SourcesTable";
import { StructureTabs } from "@/components/admin/structure/StructureTabs";
import { StudyYearsTable } from "@/components/admin/structure/StudyYearsTable";
import { SOURCE_TABLE, structureTabFromParams, type StructureTab } from "@/lib/admin/structure-tabs";
import { isTableFiltered, tableStateFromParams } from "@/lib/admin/table-url";
import { first, type Params } from "@/lib/sessions/url";
import { getYearTree } from "@/server/admin/modules";
import { listSourcesAdmin, listStudyYearsAdmin } from "@/server/admin/structure";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Structure" };

export default function StructurePage({ searchParams }: PageProps<"/admin/structure">) {
  return (
    <AdminPage
      breadcrumb={[{ label: "Contenu" }, { label: "Structure" }]}
      title="Structure"
      summary="Années d'étude, modules, cours et sources des examens."
    >
      <Suspense fallback={<DataTableSkeleton label="la structure" rows={7} />}>
        <StructureContent searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function StructureContent({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePermission("structure.manage");
  const params = await searchParams;
  const tab = structureTabFromParams(params);
  return (
    <StructureTabs tab={tab}>
      <TabContent tab={tab} params={params} />
    </StructureTabs>
  );
}

async function TabContent({ tab, params }: { tab: StructureTab; params: Params }) {
  if (tab === "modules") {
    const tree = await getYearTree(first(params.year));
    if (!tree) return <p className="text-sm text-muted-foreground">Aucune année d&apos;étude.</p>;
    // Keyed by year: switching year starts on its first module
    return <ModulesEditor key={tree.year.id} tree={tree} initialModuleId={first(params.module)} />;
  }
  if (tab === "sources") {
    const state = tableStateFromParams(params, SOURCE_TABLE);
    const data = await listSourcesAdmin(state);
    const canReorder = state.sort === "order" && !isTableFiltered(state);
    // Keyed by the query so the optimistic list restarts with each new view
    return <SourcesTable key={JSON.stringify(state)} data={data} canReorder={canReorder} size={state.size} />;
  }
  const years = await listStudyYearsAdmin();
  return <StudyYearsTable years={years} />;
}
