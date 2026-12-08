import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UserTable } from "@/components/admin/users/UserTable";
import { Skeleton } from "@/components/ui/skeleton";
import { isTableFiltered } from "@/lib/admin/table-url";
import { usersStateFromParams } from "@/lib/admin/users";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import type { Params } from "@/lib/sessions/url";
import { getUsersSummary, listUsersAdmin } from "@/server/admin/users";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Utilisateurs" };

export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<UsersSkeleton />}>
      <UsersFrame searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadUsers(searchParams: Promise<Params>) {
  // Permission first: it marks the render as per-request
  const [, params] = await Promise.all([requirePermission("users.manage"), searchParams]);
  const now = new Date();
  const state = usersStateFromParams(params);
  const [result, summary] = await Promise.all([listUsersAdmin(state, now), getUsersSummary(now)]);
  return { state, result, summary, now: now.getTime() };
}

async function UsersFrame({ searchParams }: { searchParams: Promise<Params> }) {
  const { state, result, summary, now } = await loadUsers(searchParams);
  const number = (n: number) => n.toLocaleString("fr-FR");

  return (
    <AdminPage
      breadcrumb={[{ label: "Toutes les facultés", href: ADMIN_ROOT }, { label: "Utilisateurs" }]}
      title="Utilisateurs"
      summary={`${summary.users > 1 ? `${number(summary.users)} utilisateurs` : plural(summary.users, "utilisateur")} · ${number(summary.subscribers)} abonné${summary.subscribers > 1 ? "s" : ""} actif${summary.subscribers > 1 ? "s" : ""}`}
    >
      <UserTable
        result={result}
        size={state.size}
        filtered={isTableFiltered(state) || state.from !== null || state.to !== null}
        now={now}
      />
    </AdminPage>
  );
}

function UsersSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6">
      <div className="grid gap-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-9 w-full rounded-lg" />
      <DataTableSkeleton label="les utilisateurs" rows={8} />
    </div>
  );
}
