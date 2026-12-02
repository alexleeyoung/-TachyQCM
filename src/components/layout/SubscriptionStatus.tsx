"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { formatDate } from "@/lib/format";

const WARNING_DAYS = 30;

export function SubscriptionStatus() {
  const { year, subscription, daysLeft, withYear } = useSelectedYear();

  if (!year || !subscription || daysLeft === null) return null;

  const expiresSoon = daysLeft < WARNING_DAYS;

  return (
    <div className="rounded-2xl border bg-card p-3.5 text-xs shadow-card group-data-[collapsible=icon]:hidden dark:shadow-none">
      <p className="font-semibold text-foreground">{year.name}</p>
      <p className="mt-0.5 text-muted-foreground">
        expire le {formatDate(subscription.expiresAt)}
      </p>
      {expiresSoon && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <Badge variant="outline" className="border-qroc/30 bg-qroc/10 text-qroc">
            <TriangleAlert /> {daysLeft} j restants
          </Badge>
          <Link
            href={`${withYear("/subscription")}#year-${year.slug}`}
            className="rounded-sm font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LinkPendingLabel>Renouveler</LinkPendingLabel>
          </Link>
        </div>
      )}
    </div>
  );
}
