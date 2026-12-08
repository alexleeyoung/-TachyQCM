import Link from "next/link";
import { Suspense } from "react";

import { EntityHistoryList } from "@/components/admin/audit/EntityHistoryList";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ENTITY_HISTORY_LIMIT, entityLogHref } from "@/lib/admin/audit";
import { can } from "@/lib/permissions";
import { getEntityHistory } from "@/server/admin/audit";
import { getSessionUser } from "@/server/auth";
import { cn } from "@/lib/utils";

interface EntityHistoryProps {
  /** Entity types of the rows (a question also has its reports' rows). */
  types: readonly string[];
  entityId: string;
  /** For ids only unique within a faculty (code batch labels). */
  facultyId?: string;
  className?: string;
}

/** "Historique": the last changes of one entity, "Tout voir" opens the log filtered on it. Admins only. */
export function EntityHistory(props: EntityHistoryProps) {
  return (
    <Suspense fallback={<HistorySkeleton className={props.className} />}>
      <HistoryCard {...props} />
    </Suspense>
  );
}

async function HistoryCard({ types, entityId, facultyId, className }: EntityHistoryProps) {
  const user = await getSessionUser();
  if (!can(user?.role, "audit.view")) return null;
  const items = await getEntityHistory(types, entityId, { facultyId });

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base">Historique</CardTitle>
        <CardDescription>
          {items.length === 0 ? "Aucune modification enregistrée." : `${items.length >= ENTITY_HISTORY_LIMIT ? `${ENTITY_HISTORY_LIMIT} dernières` : "Les"} modifications`}
        </CardDescription>
        {items.length > 0 && (
          <CardAction>
            <Link href={entityLogHref(types, entityId, facultyId)} className="text-sm text-primary hover:underline">
              Tout voir
            </Link>
          </CardAction>
        )}
      </CardHeader>
      {items.length > 0 && (
        <CardContent className="px-0">
          <EntityHistoryList items={items} />
        </CardContent>
      )}
    </Card>
  );
}

function HistorySkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("grid gap-3 rounded-2xl border p-4", className)} aria-busy="true">
      <span className="sr-only">Chargement de l&apos;historique</span>
      <Skeleton className="h-5 w-28" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
