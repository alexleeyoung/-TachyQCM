"use client";

import { useOptimistic, type ReactNode } from "react";
import Link from "next/link";
import { ChevronsUpDown, GraduationCap, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { usePendingTransition } from "@/components/shared/PendingProvider";
import { Spinner } from "@/components/shared/Spinner";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { facultyPath } from "@/lib/faculty/paths";
import { cn } from "@/lib/utils";
import { findYearSubscription, YEAR_WARNING_DAYS, yearCardLine, yearMenuLine } from "@/lib/years";
import { TrialCountdown, useTrialCountdownText } from "@/components/trial/TrialCountdown";
import { activateTrialHref, trialOpensYear } from "@/lib/subscriptions/trial-popup";
import type { TrialPeriodView } from "@/types/trial";

/**
 * The sidebar footer card: the selected year and its expiry, and (with several open years)
 * the year picker that used to sit in the top bar. Folded to icons: one icon opening the menu.
 */
export function SidebarYearCard() {
  const { activeYears, year, setYear, withYear } = useSelectedYear();
  const { subscriptions, user, trial } = useShellData();
  const { state, isMobile } = useSidebar();
  const { isPending, startTransition } = usePendingTransition();
  // Shows the chosen year at once; the page keeps the old year (dimmed) until the new data arrives
  const [shownSlug, setShownSlug] = useOptimistic(year?.slug ?? "");

  function changeYear(slug: string) {
    if (slug === shownSlug) return;
    startTransition(() => {
      setShownSlug(slug);
      setYear(slug);
    });
  }

  const shown = activeYears.find((y) => y.slug === shownSlug) ?? year;
  const subscription = shown ? findYearSubscription(subscriptions, shown.id) : undefined;
  // Free trial: "Essai gratuit · 2 j 5 h" (or "via essai · 3A Alger") instead of the expiry
  const trialVia = trialOpensYear(trial, subscription);
  const trialRunning = trial?.kind === "running" ? trial : null;
  const countdown = useTrialCountdownText(trialVia && trialRunning ? trialRunning.expiresAt : null);
  const line =
    trialVia === "visit" && trialRunning
      ? `via essai · ${trialRunning.levelShortLabel}`
      : (countdown ?? yearCardLine(subscription, user.role !== "USER"));
  const canPick = activeYears.length > 1;

  const menu = (side: "top" | "right", trigger: ReactNode) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={side === "top" ? "start" : "end"}
        sideOffset={8}
        className={cn("rounded-xl", side === "top" ? "w-(--radix-dropdown-menu-trigger-width) min-w-52" : "min-w-56")}
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">Année d&apos;étude</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={shownSlug} onValueChange={changeYear}>
          {activeYears.map((y) => {
            const sub = yearMenuLine(y, subscriptions);
            return (
              <DropdownMenuRadioItem key={y.id} value={y.slug} className="rounded-lg">
                <span className="grid leading-tight">
                  <span className="font-medium">{y.name}</span>
                  {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Folded to icons (desktop): one icon, its tooltip names the year
  if (state === "collapsed" && !isMobile) {
    const tooltip = shown ? [shown.name, line].filter(Boolean).join(" · ") : "Aucune année";
    const button = (
      <SidebarMenuButton
        tooltip={tooltip}
        aria-label={shown ? `Année d'étude : ${shown.name}${canPick ? ", changer" : ""}` : "Aucune année"}
        aria-busy={isPending || undefined}
        className="h-10 rounded-xl px-3"
      >
        {isPending ? <Spinner className="size-4" /> : <GraduationCap className="size-4 text-primary" />}
      </SidebarMenuButton>
    );
    return (
      <SidebarMenu>
        <SidebarMenuItem>{canPick ? menu("right", button) : button}</SidebarMenuItem>
      </SidebarMenu>
    );
  }

  if (!shown) {
    return (
      <div className="rounded-2xl border bg-card p-3.5 text-xs text-muted-foreground shadow-card dark:shadow-none" aria-disabled="true">
        Aucune année
      </div>
    );
  }

  const head = (
    <>
      <span className="flex items-center gap-2">
        <span className="font-semibold text-foreground">{shown.name}</span>
        <Spinner
          className={cn(
            "size-3.5 text-muted-foreground transition-opacity duration-150",
            isPending ? "opacity-100 delay-150" : "opacity-0 delay-0",
          )}
        />
        {canPick && <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />}
      </span>
      {trialVia === "direct" && trialRunning ? (
        <TrialCountdown expiresAt={trialRunning.expiresAt} className="mt-0.5 block" />
      ) : (
        line && <span className="mt-0.5 block text-muted-foreground">{line}</span>
      )}
    </>
  );

  return (
    <div className="rounded-2xl border bg-card text-xs shadow-card dark:shadow-none">
      {canPick ? (
        menu(
          "top",
          <button
            type="button"
            aria-label={`Année d'étude : ${shown.name}, changer`}
            aria-busy={isPending || undefined}
            className="block w-full rounded-2xl p-3.5 text-left outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
          >
            {head}
          </button>,
        )
      ) : (
        <div className="p-3.5">{head}</div>
      )}
      {trialVia && trialRunning ? (
        <TrialActivateRow trial={trialRunning} />
      ) : (
        <RenewRow yearSlug={shown.slug} subscription={subscription} withYear={withYear} />
      )}
    </div>
  );
}

/** Under a year opened by the running trial: "Activer" (like "Renouveler"), to the trial's faculty. */
function TrialActivateRow({ trial }: { trial: TrialPeriodView }) {
  return (
    <div className="-mt-1 flex items-center justify-between gap-2 px-3.5 pb-3.5">
      <span className="text-muted-foreground">Abonne-toi pour garder l&apos;accès</span>
      <Link
        href={activateTrialHref(trial)}
        className="rounded-sm font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LinkPendingLabel>Activer</LinkPendingLabel>
      </Link>
    </div>
  );
}

interface RenewRowProps {
  yearSlug: string;
  subscription: ReturnType<typeof findYearSubscription>;
  withYear: (href: string) => string;
}

/** "12 j restants · Renouveler" under 30 days, outside the picker button (never a link in a button). */
function RenewRow({ yearSlug, subscription, withYear }: RenewRowProps) {
  if (!subscription || subscription.daysLeft >= YEAR_WARNING_DAYS) return null;
  // Cross-faculty part 2: a visited year is renewed in the faculty that gives it
  const visit = subscription.via === "visit" && subscription.fromFacultySlug && subscription.fromLevelSlug;
  const renewHref = visit
    ? `${facultyPath(subscription.fromFacultySlug!, "/subscription")}?year=${subscription.fromLevelSlug}#year-${subscription.fromLevelSlug}`
    : `${withYear("/subscription")}#year-${yearSlug}`;

  return (
    <div className="-mt-1 flex items-center justify-between gap-2 px-3.5 pb-3.5">
      <Badge variant="outline" className="border-qroc/30 bg-qroc/10 text-qroc">
        <TriangleAlert /> {subscription.daysLeft} j restants
      </Badge>
      <Link
        href={renewHref}
        className="rounded-sm font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LinkPendingLabel>Renouveler</LinkPendingLabel>
      </Link>
    </div>
  );
}
