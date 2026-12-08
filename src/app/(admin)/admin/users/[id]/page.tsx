import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Suspense } from "react";

import { ActiveSessionCard } from "@/components/admin/users/ActiveSessionCard";
import { EntityHistory } from "@/components/admin/audit/EntityHistory";
import { StaffFacultiesCard } from "@/components/admin/users/StaffFacultiesCard";
import { SubscriptionTimeline } from "@/components/admin/users/SubscriptionTimeline";
import { UserActivityCard } from "@/components/admin/users/UserActivityCard";
import { UserHeader } from "@/components/admin/users/UserHeader";
import { UserPaymentsCard } from "@/components/admin/users/UserPaymentsCard";
import { Skeleton } from "@/components/ui/skeleton";
import { USERS_PATH } from "@/lib/admin/users";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import { getUserDetail } from "@/server/admin/users";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Utilisateur" };

export default function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<UserSkeleton />}>
      <UserContent params={params} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadUser(actorId: string, id: string) {
  const now = new Date();
  const user = await getUserDetail(actorId, id, now);
  return user ? { user, now: now.getTime() } : null;
}

async function UserContent({ params }: { params: Promise<{ id: string }> }) {
  const [actor, { id }] = await Promise.all([requirePermission("users.manage"), params]);
  const data = await loadUser(actor.id, id);
  if (!data) notFound();
  const { user, now } = data;

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6">
      <nav aria-label="Fil d'Ariane" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link href={ADMIN_ROOT} className="hover:text-foreground hover:underline">
          Toutes les facultés
        </Link>
        <span aria-hidden="true">›</span>
        <Link href={USERS_PATH} className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
          <ArrowLeft className="size-3" aria-hidden="true" /> Utilisateurs
        </Link>
      </nav>

      <UserHeader user={user} now={now} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-6">
          <SubscriptionTimeline userId={user.id} groups={user.subscriptions} grantFaculties={user.grantFaculties} transfer={user.transfer} />
          {user.role === "SUB_ADMIN" && <StaffFacultiesCard userId={user.id} assigned={user.staffFaculties} all={user.allFaculties} />}
          <ActiveSessionCard userId={user.id} role={user.role} session={user.activeSession} now={now} />
        </div>
        <div className="grid gap-6">
          <UserActivityCard activity={user.activity} />
          <UserPaymentsCard proofs={user.proofs} codes={user.codes} payments={user.payments} />
          <EntityHistory types={["user"]} entityId={user.id} />
        </div>
      </div>
    </div>
  );
}

function UserSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;utilisateur…</span>
      <Skeleton className="h-3 w-48" />
      <Skeleton className="h-28 rounded-2xl" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}
