import type { Metadata } from "next";
import { Suspense } from "react";

import { AuditLog } from "@/components/admin/audit/AuditLog";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { Skeleton } from "@/components/ui/skeleton";
import { auditStateFromParams, isAuditFiltered } from "@/lib/admin/audit";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import type { Params } from "@/lib/sessions/url";
import { getAuditFilterOptions, listAuditLogs } from "@/server/admin/audit";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Journal d'audit" };

export default function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<AuditSkeleton />}>
      <AuditFrame searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadAudit(searchParams: Promise<Params>) {
  // Permission first: it marks the render as per-request
  const [, params] = await Promise.all([requirePermission("audit.view"), searchParams]);
  const state = auditStateFromParams(params);
  const [page, options] = await Promise.all([listAuditLogs(state), getAuditFilterOptions()]);
  return { state, page, options, now: Date.now() };
}

async function AuditFrame({ searchParams }: { searchParams: Promise<Params> }) {
  const { state, page, options, now } = await loadAudit(searchParams);
  return (
    <AdminPage
      breadcrumb={[{ label: "Toutes les facultés", href: ADMIN_ROOT }, { label: "Journal d'audit" }]}
      title="Journal d'audit"
      summary="Qui a modifié quoi, quand, et ce qu'il y avait avant."
    >
      <AuditLog page={page} options={options} filtered={isAuditFiltered(state.filters)} older={state.cursor !== null} now={now} />
    </AdminPage>
  );
}

function AuditSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6" aria-busy="true">
      <span className="sr-only">Chargement du journal d&apos;audit</span>
      <div className="grid gap-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-9 w-full rounded-lg" />
      <div className="grid gap-2 rounded-xl border p-3">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-full" />
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
