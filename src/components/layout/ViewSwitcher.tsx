"use client";

import Link from "next/link";
import { FilePenLine, GraduationCap, ShieldCheck, type LucideIcon } from "lucide-react";

import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { lastPathCookie, type View, type ViewSwitch } from "@/lib/view";

interface ViewMeta {
  label: string;
  icon: LucideIcon;
  /** Accessible name of the link that goes to this view. */
  goLabel: string;
  /** User-menu entry that goes to this view. */
  menuLabel: string;
}

export const VIEW_META: Record<View, ViewMeta> = {
  student: { label: "Étudiant", icon: GraduationCap, goLabel: "Passer en vue étudiant", menuLabel: "Vue étudiant" },
  admin: { label: "Admin", icon: ShieldCheck, goLabel: "Passer en vue admin", menuLabel: "Vue admin" },
  editor: { label: "Questions", icon: FilePenLine, goLabel: "Passer à la gestion des questions", menuLabel: "Gestion des questions" },
};

/** Remembers the page being left, so switching back lands on it. */
export function rememberLastPath(leaving: View) {
  document.cookie = lastPathCookie(leaving, `${window.location.pathname}${window.location.search}`);
}

function badgeText(count: number) {
  return count > 99 ? "99+" : String(count);
}

function waitingLabel(count: number) {
  return count === 1 ? "1 élément en attente" : `${count} éléments en attente`;
}

/** The other view of a switch: where its links go. */
export function switchTarget({ current, work, studentHref, workHref, badge }: ViewSwitch) {
  return current === "student"
    ? { view: work, href: workHref, badge }
    : { view: "student" as const, href: studentHref, badge: 0 };
}

/**
 * Staff only (the shells don't render it for students). A segmented control from 768px,
 * a single icon button to the other view below.
 */
export function ViewSwitcher(props: ViewSwitch) {
  const { current, work, studentHref, workHref, badge } = props;
  const target = switchTarget(props);

  return (
    <nav aria-label="Changer de vue" className="flex items-center">
      <div className="hidden items-center gap-0.5 rounded-xl border border-border/70 bg-muted/60 p-0.5 md:flex">
        <Segment view="student" href={studentHref} current={current} badge={0} />
        <Segment view={work} href={workHref} current={current} badge={badge} />
      </div>
      <CompactSwitch current={current} view={target.view} href={target.href} badge={target.badge} />
    </nav>
  );
}

interface SegmentProps {
  view: View;
  href: string;
  current: View;
  badge: number;
}

function Segment({ view, href, current, badge }: SegmentProps) {
  const meta = VIEW_META[view];
  const className = "flex h-8 items-center gap-1.5 rounded-[0.6rem] px-2.5 text-sm font-medium transition-colors duration-150";

  if (view === current) {
    return (
      <span aria-current="page" className={cn(className, "bg-card text-foreground shadow-sm ring-1 ring-border/60")}>
        <meta.icon className="size-4 text-primary" aria-hidden="true" />
        {meta.label}
      </span>
    );
  }
  return (
    <Link
      href={href}
      onClick={() => rememberLastPath(current)}
      aria-label={badge > 0 ? `${meta.goLabel}, ${waitingLabel(badge)}` : meta.goLabel}
      className={cn(className, "text-muted-foreground outline-none hover:bg-background/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring")}
    >
      <LinkPendingIcon className="size-4">
        <meta.icon className="size-4" aria-hidden="true" />
      </LinkPendingIcon>
      {meta.label}
      {badge > 0 && (
        <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-[0.6875rem] leading-5 font-semibold text-primary-foreground tabular-nums" aria-hidden="true">
          {badgeText(badge)}
        </span>
      )}
    </Link>
  );
}

function CompactSwitch({ current, view, href, badge }: SegmentProps) {
  const meta = VIEW_META[view];
  const label = badge > 0 ? `${meta.goLabel}, ${waitingLabel(badge)}` : meta.goLabel;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon" className="relative rounded-full md:hidden">
          <Link href={href} onClick={() => rememberLastPath(current)} aria-label={label}>
            <LinkPendingIcon className="size-4">
              <meta.icon className="size-4" aria-hidden="true" />
            </LinkPendingIcon>
            {badge > 0 && (
              <span className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-background" aria-hidden="true" />
            )}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{meta.goLabel}</TooltipContent>
    </Tooltip>
  );
}
