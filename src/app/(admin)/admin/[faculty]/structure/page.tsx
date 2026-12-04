import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { ModulesEditor } from "@/components/admin/structure/ModulesEditor";
import { StructureTabs } from "@/components/admin/structure/StructureTabs";
import { StudyYearsTable } from "@/components/admin/structure/StudyYearsTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { structureTabFromParams, type StructureTab } from "@/lib/admin/structure-tabs";
import { deName } from "@/lib/faculty/labels";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { listFacultyYearsAdmin } from "@/server/admin/faculties";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getYearTree } from "@/server/admin/modules";
import { requirePermission } from "@/server/auth";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Structure" };

export default function StructurePage({ params, searchParams }: PageProps<"/admin/[faculty]/structure">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="la structure" rows={7} />}>
      <StructureContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function StructureContent({ params, searchParams }: { params: Promise<{ faculty: string }>; searchParams: Promise<Params> }) {
  const [, faculty, query] = await Promise.all([
    requirePermission("structure.manage"),
    params.then((p) => resolveAdminFaculty(p.faculty)),
    searchParams,
  ]);
  const tab = structureTabFromParams(query);
  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Contenu" }, { label: "Structure" }]}
      title="Structure"
      summary={`Années, modules et cours ${deName(faculty.name)}.`}
    >
      <StructureTabs tab={tab}>
        <TabContent tab={tab} faculty={faculty} query={query} />
      </StructureTabs>
    </AdminPage>
  );
}

async function TabContent({ tab, faculty, query }: { tab: StructureTab; faculty: FacultySummary; query: Params }) {
  if (tab === "modules") {
    const tree = await getYearTree(faculty.id, first(query.year));
    if (!tree) return <NoOpenYear facultySlug={faculty.slug} />;
    // Keyed by year: switching year starts on its first module
    return <ModulesEditor key={tree.year.id} tree={tree} initialModuleId={first(query.module)} />;
  }
  const { rows, now } = await loadYears(faculty.id);
  return <StudyYearsTable rows={rows} now={now} />;
}

/** Outside the component: the request time is read once, not during render. */
async function loadYears(facultyId: string) {
  const now = Date.now();
  return { rows: await listFacultyYearsAdmin(facultyId, new Date(now)), now };
}

function NoOpenYear({ facultySlug }: { facultySlug: string }) {
  return (
    <Card className="py-0">
      <Empty className="py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarPlus aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Aucune année ouverte</EmptyTitle>
          <EmptyDescription>Ouvre d&apos;abord une année dans cette faculté, puis ajoute ses modules et ses cours.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href={adminFacultyPath(facultySlug, "/structure")}>Aller à l&apos;onglet Années</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </Card>
  );
}
