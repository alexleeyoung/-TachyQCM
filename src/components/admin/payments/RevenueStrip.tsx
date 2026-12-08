import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { changeText, monthLabel, shiftMonth } from "@/lib/admin/payments";
import { formatPrice, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RevenueLine, RevenueSummary } from "@/types/admin-payments";

interface RevenueStripProps {
  revenue: RevenueSummary;
  /** The current Algiers month: no "next" link past it. */
  currentMonth: string;
  /** Link to the same view for another month. */
  monthHref: (month: string) => string;
  /** "à Oran" under the title when one faculty is selected. */
  facultyName: string | null;
}

/**
 * Approved receipts of a month next to the month before (approval date, Algiers time):
 * the total, then per faculty (bars in faculty colors), or per level inside one faculty.
 */
export function RevenueStrip({ revenue, currentMonth, monthHref, facultyName }: RevenueStripProps) {
  const previousMonth = shiftMonth(revenue.month, -1);
  const lines = revenue.levels
    ? revenue.levels.map((l) => ({ key: l.id, label: l.label, color: null, hidden: false, ...pick(l) }))
    : revenue.faculties.map((f) => ({ key: f.id, label: f.name, color: f.color, hidden: !f.isActive, ...pick(f) }));
  const max = Math.max(1, ...lines.map((l) => Math.max(l.amount, l.previousAmount)));
  const change = changeText(revenue.current.amount, revenue.previous.amount);

  return (
    <Card className="gap-4 px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 className="font-semibold">
            Encaissé en {monthLabel(revenue.month)}
            {facultyName && <span className="font-normal text-muted-foreground"> · {facultyName}</span>}
          </h2>
          <p className="text-sm text-muted-foreground">Reçus approuvés, au prix payé par l&apos;étudiant (heure d&apos;Alger).</p>
        </div>
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-sm" aria-label={`Mois précédent (${monthLabel(previousMonth)})`}>
            <Link href={monthHref(previousMonth)} scroll={false}>
              <ChevronLeft />
            </Link>
          </Button>
          {revenue.month < currentMonth ? (
            <Button asChild variant="outline" size="icon-sm" aria-label={`Mois suivant (${monthLabel(shiftMonth(revenue.month, 1))})`}>
              <Link href={monthHref(shiftMonth(revenue.month, 1))} scroll={false}>
                <ChevronRight />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="icon-sm" disabled aria-label="Mois suivant">
              <ChevronRight />
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <Total label={monthLabel(revenue.month)} line={revenue.current} strong />
        <Total label={monthLabel(previousMonth)} line={revenue.previous} />
        {change && (
          <Badge variant="secondary" className={cn("mb-1 tabular-nums", change.startsWith("+") && "text-emerald-700 dark:text-emerald-400", change.startsWith("−") && "text-red-700 dark:text-red-400")}>
            {change} vs {monthLabel(previousMonth).split(" ")[0]}
          </Badge>
        )}
      </div>

      {lines.length > 0 && (
        <ul aria-label={revenue.levels ? "Par niveau" : "Par faculté"} className="grid gap-2.5">
          {lines.map((l) => (
            <li key={l.key} data-faculty-color={l.color ?? undefined} className="grid gap-1 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-medium">{l.label}</span>
                {l.hidden && <Badge variant="secondary">Masquée</Badge>}
              </span>
              <span className="grid gap-0.5">
                <progress
                  value={l.amount}
                  max={max}
                  aria-label={`${l.label} : ${formatPrice(l.amount)}`}
                  className={cn(
                    "h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-muted",
                    l.color
                      ? "[&::-moz-progress-bar]:bg-faculty [&::-webkit-progress-value]:bg-faculty"
                      : "[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary",
                  )}
                />
                <progress
                  value={l.previousAmount}
                  max={max}
                  aria-label={`${l.label}, mois précédent : ${formatPrice(l.previousAmount)}`}
                  className="h-1 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-muted-foreground/40 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-muted-foreground/40"
                />
              </span>
              <span className="text-right tabular-nums">
                <span className="font-medium">{formatPrice(l.amount)}</span>
                <span className="text-xs text-muted-foreground"> · {plural(l.count, "reçu")}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {lines.length > 0 && <p className="text-xs text-muted-foreground">Barre fine : {monthLabel(previousMonth)}.</p>}
    </Card>
  );
}

function pick(line: RevenueLine & { previousAmount: number }) {
  return { amount: line.amount, count: line.count, previousAmount: line.previousAmount };
}

function Total({ label, line, strong = false }: { label: string; line: RevenueLine; strong?: boolean }) {
  return (
    <div className="grid">
      <span className="text-xs text-muted-foreground first-letter:uppercase">{label}</span>
      <span className={cn("tabular-nums", strong ? "text-2xl font-semibold" : "text-lg text-muted-foreground")}>{formatPrice(line.amount)}</span>
      <span className="text-xs text-muted-foreground">{line.count} reçu{line.count > 1 ? "s" : ""} approuvé{line.count > 1 ? "s" : ""}</span>
    </div>
  );
}
