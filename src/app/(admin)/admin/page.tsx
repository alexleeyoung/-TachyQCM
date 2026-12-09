import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Plus } from "lucide-react";

import { CodeSearch } from "@/components/admin/codes/CodeSearch";
import { ContinueFacultyCard, FacultyAdminCard, GlobalAdminLinks } from "@/components/admin/faculties/FacultyCards";
import { BusinessStatsBlock } from "@/components/admin/stats/BusinessStatsBlock";
import { FacultyBreakdownTable } from "@/components/admin/stats/FacultyBreakdownTable";
import { PeriodSwitch } from "@/components/admin/stats/PeriodSwitch";
import { StatsSkeleton } from "@/components/admin/stats/StatsSkeleton";
import { TransferSubscriptionDialog } from "@/components/admin/subscriptions/TransferSubscriptionDialog";
import { WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { Button } from "@/components/ui/button";
import { statRangeFromParams } from "@/lib/admin/stats";
import { ADMIN_FACULTIES_PATH, ADMIN_FACULTY_COOKIE, ADMIN_ROOT } from "@/lib/faculty/paths";
import { can } from "@/lib/permissions";
import { getFacultyCards } from "@/server/admin/faculties";
import { getBusinessStats, getFacultyBreakdown } from "@/server/admin/stats";
import type { StatRange } from "@/types/admin-stats";
import { requirePermission } from "@/server/auth";
import { getStaffUser } from "@/server/staff";

export const metadata: Metadata = { title: "Facultés" };

export default function AdminHomePage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<WorkHomeSkeleton />}>
      <AdminFaculties searchParams={searchParams} />
    </Suspense>
  );
}

/** `/admin`: one card per faculty, the numbers of every faculty, then what every faculty shares. */
async function AdminFaculties({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const [session, cookieStore, query] = await Promise.all([requirePermission("admin.access"), cookies(), searchParams]);
  const range = statRangeFromParams(query.range);
  const [user, data] = await Promise.all([getStaffUser(session.id), getFacultyCards()]);
  const lastSlug = cookieStore.get(ADMIN_FACULTY_COOKIE)?.value;
  const last = data.cards.find((c) => c.slug === lastSlug);
  const manage = can(session.role, "faculties.manage");
  const transfer = can(session.role, "subscriptions.transfer");
  const codes = can(session.role, "codes.generate");

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8">
      <WorkHomeHeader eyebrow="Mode admin" firstName={user.firstName} subtitle="Choisis une faculté pour gérer sa structure et ses examens." />

      {last && <ContinueFacultyCard faculty={last} />}

      <WorkSection
        title="Facultés"
        action={
          manage && (
            <Button asChild size="sm">
              <Link href={`${ADMIN_FACULTIES_PATH}?new=1`}>
                <Plus /> Nouvelle faculté
              </Link>
            </Button>
          )
        }
      >
        {data.cards.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune faculté pour l&apos;instant.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.cards.map((card) => (
              <li key={card.id}>
                <FacultyAdminCard faculty={card} manage={manage} />
              </li>
            ))}
          </ul>
        )}
      </WorkSection>

      <WorkSection title="Chiffres · toutes les facultés" action={<PeriodSwitch range={range} basePath={ADMIN_ROOT} />}>
        <Suspense key={range} fallback={<StatsSkeleton />}>
          <GlobalStats range={range} />
        </Suspense>
      </WorkSection>

      {(manage || transfer || codes) && (
        <WorkSection title="Toutes les facultés" action={transfer && <TransferSubscriptionDialog />}>
          {manage && <GlobalAdminLinks pendingReceipts={data.pendingReceipts} />}
          {codes && (
            <div className="mt-4 grid gap-3 rounded-2xl border bg-card p-4 sm:p-5">
              <div>
                <h3 className="font-semibold">Retrouver un code d&apos;activation</h3>
                <p className="text-sm text-muted-foreground">Toutes les facultés : le préfixe du code (TQ-ORA-…) indique la sienne.</p>
              </div>
              <CodeSearch />
            </div>
          )}
        </WorkSection>
      )}
    </div>
  );
}

/** Numbers of every faculty (cached a few minutes), then one row per faculty. */
async function GlobalStats({ range }: { range: StatRange }) {
  const [stats, breakdown] = await Promise.all([getBusinessStats(range, null), getFacultyBreakdown(range)]);
  return (
    <div className="grid gap-4">
      <BusinessStatsBlock stats={stats} scope="global" />
      <FacultyBreakdownTable rows={breakdown} range={range} />
    </div>
  );
}
