import type { Metadata } from "next";
import { Suspense } from "react";

import { BatchTable } from "@/components/admin/codes/BatchTable";
import { CodeSearch } from "@/components/admin/codes/CodeSearch";
import { GenerateCodesButton } from "@/components/admin/codes/GenerateCodesButton";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { Card } from "@/components/ui/card";
import { BATCH_TABLE, algiersDay, batchTotals, defaultDeadlineDay, maxDeadlineDay, queryBatches } from "@/lib/admin/codes";
import { isTableFiltered, tableStateFromParams } from "@/lib/admin/table-url";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { listBatches } from "@/server/admin/codes";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Codes" };

type FacultyParams = Promise<{ faculty: string }>;

/** "1 240 codes", "1 utilisé" */
function countText(n: number, one: string, many: string): string {
  return `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
}

export default function CodesPage({ params, searchParams }: PageProps<"/admin/[faculty]/codes">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les lots de codes" rows={6} />}>
      <CodesFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadCodes(params: FacultyParams, searchParams: Promise<Params>) {
  const [, faculty, query] = await Promise.all([
    requirePermission("codes.generate"),
    params.then((p) => resolveAdminFaculty(p.faculty)),
    searchParams,
  ]);
  const now = new Date();
  const overview = await listBatches(faculty.id, now);
  return { faculty, query, overview, now };
}

async function CodesFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { faculty, query, overview, now } = await loadCodes(params, searchParams);
  const state = tableStateFromParams(query, BATCH_TABLE);
  const result = queryBatches(overview.batches, state);
  const totals = batchTotals(overview.batches);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Suivi" }, { label: "Codes" }]}
      title={`Codes d'activation · ${faculty.name}`}
      summary={[
        countText(totals.total, "code", "codes"),
        countText(totals.used, "utilisé", "utilisés"),
        countText(totals.expired, "expiré", "expirés"),
      ].join(" · ")}
      actions={
        <GenerateCodesButton
          years={overview.years}
          labels={overview.labels}
          now={now.getTime()}
          defaultDay={defaultDeadlineDay(now)}
          minDay={algiersDay(now)}
          maxDay={maxDeadlineDay(now)}
          openInitially={first(query.new) === "1"}
        />
      }
    >
      <Card className="gap-3 px-4 py-4 sm:px-6">
        <div>
          <h2 className="font-semibold">Retrouver un code</h2>
          <p className="text-sm text-muted-foreground">Un étudiant dit que son code ne marche pas : tape-le pour voir son état et qui l&apos;a activé.</p>
        </div>
        <CodeSearch />
      </Card>
      <BatchTable result={result} size={state.size} years={overview.years} filtered={isTableFiltered(state)} now={now.getTime()} />
    </AdminPage>
  );
}
