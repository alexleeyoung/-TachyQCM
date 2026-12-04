import type { Metadata } from "next";
import { Suspense } from "react";

import { FacultiesTable } from "@/components/admin/faculties/FacultiesTable";
import { FacultiesTabs } from "@/components/admin/faculties/FacultiesTabs";
import { LevelsTable } from "@/components/admin/faculties/LevelsTable";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { FACULTY_STATUSES, filterFacultyRows } from "@/lib/admin/faculties";
import { facultiesTabFromParams, type FacultiesTab } from "@/lib/admin/structure-tabs";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import { isPublicStorageConfigured } from "@/lib/r2";
import { first, type Params } from "@/lib/sessions/url";
import { listFacultiesAdmin, listLevelsAdmin } from "@/server/admin/faculties";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Facultés" };

export default function FacultiesPage({ searchParams }: PageProps<"/admin/faculties">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les niveaux" rows={7} />}>
      <FacultiesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function FacultiesContent({ searchParams }: { searchParams: Promise<Params> }) {
  const [, params] = await Promise.all([requirePermission("faculties.manage"), searchParams]);
  const tab = facultiesTabFromParams(params);

  return (
    <AdminPage
      breadcrumb={[{ label: "Toutes les facultés", href: ADMIN_ROOT }, { label: "Facultés" }]}
      title="Facultés"
      summary="Les facultés et les niveaux d'études communs à toutes."
    >
      <FacultiesTabs tab={tab}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="cet onglet" rows={7} />}>
          <TabContent tab={tab} params={params} />
        </Suspense>
      </FacultiesTabs>
    </AdminPage>
  );
}

async function TabContent({ tab, params }: { tab: FacultiesTab; params: Params }) {
  if (tab === "levels") return <LevelsTable levels={await listLevelsAdmin()} />;
  const all = await listFacultiesAdmin();
  const query = first(params.q) ?? "";
  const statuses = (first(params.status) ?? "").split(",").filter((s) => (FACULTY_STATUSES as readonly string[]).includes(s));
  const rows = filterFacultyRows(all, query, statuses);
  return (
    <FacultiesTable
      rows={rows}
      counts={{ active: all.filter((f) => f.isActive).length, hidden: all.filter((f) => !f.isActive).length }}
      filtered={query.trim() !== "" || statuses.length > 0}
      emblemUploads={isPublicStorageConfigured()}
      openCreate={first(params.new) === "1"}
    />
  );
}
