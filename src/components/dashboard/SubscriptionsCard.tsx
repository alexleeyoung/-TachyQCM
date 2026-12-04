import { FacultyLink } from "@/components/faculty/FacultyLink";
import { GraduationCap, KeyRound, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { formatDate } from "@/lib/format";
import type { ActiveSubscription } from "@/types/dashboard";

const WARNING_DAYS = 30;

export function SubscriptionsCard({ subscriptions }: { subscriptions: ActiveSubscription[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold tracking-tight">Mes abonnements</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {subscriptions.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-4 text-center text-sm text-muted-foreground">
            Aucun abonnement actif.
          </p>
        ) : (
          <ul className="space-y-2">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-muted-foreground ring-1 ring-border">
                  <GraduationCap className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{sub.yearName}</p>
                  <p className="text-xs text-muted-foreground">expire le {formatDate(sub.expiresAt)}</p>
                </div>
                {sub.daysLeft < WARNING_DAYS && (
                  <Badge variant="outline" className="border-qroc/30 bg-qroc/10 text-qroc">
                    <TriangleAlert /> {sub.daysLeft} j
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
        <Button variant="outline" className="w-full rounded-xl" asChild>
          <FacultyLink href="/subscription#code">
            <LinkPendingIcon>
              <KeyRound />
            </LinkPendingIcon>{" "}
            Activer un code
          </FacultyLink>
        </Button>
      </CardContent>
    </Card>
  );
}

export function SubscriptionsCardSkeleton() {
  return (
    <Card aria-busy="true">
      <span className="sr-only">Chargement des abonnements…</span>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="space-y-2">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="mt-2 h-9 w-full rounded-xl" />
      </CardContent>
    </Card>
  );
}
