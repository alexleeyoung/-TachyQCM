import { CalendarCheck, CalendarX, Hourglass, MailWarning, ShieldCheck } from "lucide-react";

import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SubscriptionPageData } from "@/types/subscription";

function StatChip({ icon: Icon, children, tone = "default" }: { icon: typeof CalendarCheck; children: React.ReactNode; tone?: "default" | "warning" | "success" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur",
        tone === "default" && "border-border/60 bg-background/70",
        tone === "warning" && "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        tone === "success" && "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Page header: title + stat chips (active years, next expiry, email status). */
export function SubscriptionHero({ data }: { data: SubscriptionPageData }) {
  const active = data.subscriptions.filter((s) => s.status !== "expired");
  const next = active.length ? active.reduce((a, b) => (a.coverageEnd < b.coverageEnd ? a : b)) : null;

  return (
    <header className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-card md:p-7 dark:shadow-none motion-safe:animate-rise-in">
      <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow text-primary">Abonnement</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">Ton accès TachyQCM</h1>
          <p className="mt-1 text-sm text-muted-foreground">Active une année avec un code ou un reçu de paiement.</p>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          <StatChip icon={active.length ? CalendarCheck : CalendarX}>
            {active.length === 0 ? "Aucune année active" : active.length === 1 ? "1 année active" : `${active.length} années actives`}
          </StatChip>
          {next && (
            <StatChip icon={Hourglass} tone={next.status === "expiring" ? "warning" : "default"}>
              Prochaine expiration · {formatDate(next.coverageEnd)}
            </StatChip>
          )}
          {data.emailVerified ? (
            <StatChip icon={ShieldCheck} tone="success">
              Email confirmé
            </StatChip>
          ) : (
            <StatChip icon={MailWarning} tone="warning">
              Email à confirmer
            </StatChip>
          )}
        </div>
      </div>
    </header>
  );
}
