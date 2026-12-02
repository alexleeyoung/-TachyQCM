"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useSelectedYear } from "@/hooks/use-selected-year";

const WARNING_DAYS = 30;

const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Africa/Algiers",
});

export function SubscriptionStatus() {
  const { year, subscription, daysLeft, withYear } = useSelectedYear();

  if (!year || !subscription || daysLeft === null) return null;

  const expiresSoon = daysLeft < WARNING_DAYS;

  return (
    <div className="rounded-lg border bg-background p-3 text-xs group-data-[collapsible=icon]:hidden">
      <p className="font-medium text-foreground">
        {year.name} · expire le {DATE_FORMAT.format(new Date(subscription.expiresAt))}
      </p>
      {expiresSoon && (
        <div className="mt-2 flex items-center justify-between gap-2">
          <Badge variant="outline" className="border-qroc/40 text-qroc">
            <TriangleAlert /> {daysLeft} j restants
          </Badge>
          <Link
            href={withYear("/subscription")}
            className="rounded-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Renouveler
          </Link>
        </div>
      )}
    </div>
  );
}
