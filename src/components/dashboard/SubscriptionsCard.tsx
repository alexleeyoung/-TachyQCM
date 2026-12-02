import Link from "next/link";
import { KeyRound, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import type { ActiveSubscription } from "@/types/dashboard";

const WARNING_DAYS = 30;

export function SubscriptionsCard({ subscriptions }: { subscriptions: ActiveSubscription[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mes abonnements</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {subscriptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun abonnement actif.</p>
        ) : (
          <ul className="space-y-3">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{sub.yearName}</p>
                  <p className="text-xs text-muted-foreground">expire le {formatDate(sub.expiresAt)}</p>
                </div>
                {sub.daysLeft < WARNING_DAYS && (
                  <Badge variant="outline" className="border-qroc/40 text-qroc">
                    <TriangleAlert /> {sub.daysLeft} j
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
        <Button variant="outline" className="w-full" asChild>
          <Link href="/subscription">
            <KeyRound /> Activer un code
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export function SubscriptionsCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-36" />
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </CardContent>
    </Card>
  );
}
