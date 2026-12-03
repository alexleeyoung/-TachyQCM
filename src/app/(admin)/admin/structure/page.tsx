import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { ModulesEditor } from "@/components/admin/structure/ModulesEditor";
import { StructureTabs } from "@/components/admin/structure/StructureTabs";
import { StudyYearsTable } from "@/components/admin/structure/StudyYearsTable";
import { structureTabFromParams, type StructureTab } from "@/lib/admin/structure-tabs";
import { first, type Params } from "@/lib/sessions/url";
import { getYearTree } from "@/server/admin/modules";
import { listStudyYearsAdmin } from "@/server/admin/structure";
import { requirePermission } from "@/server/auth";
import { getDefaultFaculty } from "@/server/faculties";

export const metadata: Metadata = { title: "Structure" };

export default function StructurePage({ searchParams }: PageProps<"/admin/structure">) {
  return (
    <AdminPage
      breadcrumb={[{ label: "Contenu" }, { label: "Structure" }]}
      title="Structure"
      summary="Années d'étude, modules et cours."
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
  // TODO(faculty-4): the faculty comes from the admin URL (`/admin/[faculty]/…`)
  const faculty = await getDefaultFaculty();
  if (tab === "modules") {
    const tree = await getYearTree(faculty.id, first(params.year));
    if (!tree) return <p className="text-sm text-muted-foreground">Aucune année d&apos;étude.</p>;
    // Keyed by year: switching year starts on its first module
    return <ModulesEditor key={tree.year.id} tree={tree} initialModuleId={first(params.module)} />;
  }
  const years = await listStudyYearsAdmin(faculty.id);
  return <StudyYearsTable years={years} />;
}
