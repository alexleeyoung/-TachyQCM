import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { Suspense } from "react";

import { FacultiesTabs } from "@/components/admin/faculties/FacultiesTabs";
import { LevelsTable } from "@/components/admin/faculties/LevelsTable";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { SoonBadge } from "@/components/work/WorkHome";
import { Button } from "@/components/ui/button";
import { facultiesTabFromParams, type FacultiesTab } from "@/lib/admin/structure-tabs";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import type { Params } from "@/lib/sessions/url";
import { listLevelsAdmin } from "@/server/admin/faculties";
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
          <TabContent tab={tab} />
        </Suspense>
      </FacultiesTabs>
    </AdminPage>
  );
}

async function TabContent({ tab }: { tab: FacultiesTab }) {
  if (tab === "levels") return <LevelsTable levels={await listLevelsAdmin()} />;
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-8 text-center">
      <Building2 className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="flex items-center gap-2 font-semibold">
        Créer et modifier les facultés <SoonBadge />
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        En attendant, chaque faculté se gère depuis sa carte : structure, années ouvertes et examens.
      </p>
      <Button asChild variant="outline">
        <Link href={ADMIN_ROOT}>Voir les facultés</Link>
      </Button>
    </div>
  );
}
