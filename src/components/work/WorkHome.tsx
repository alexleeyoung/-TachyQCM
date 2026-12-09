import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";

import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function SoonBadge({ className }: { className?: string }) {
  return (
    <Badge variant="secondary" className={cn("text-[0.625rem] font-semibold tracking-wide uppercase", className)}>
      Bientôt
    </Badge>
  );
}

export function WorkHomeHeader({ eyebrow, firstName, subtitle }: { eyebrow: string; firstName: string; subtitle: string }) {
  return (
    <header className="space-y-1">
      <p className="eyebrow text-primary!">{eyebrow}</p>
      <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Bonjour {firstName} 👋</h1>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </header>
  );
}

export function WorkSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

interface CountCardProps {
  icon: LucideIcon;
  /** Tailwind classes of the icon chip (background + text color). */
  tone: string;
  count: number;
  label: string;
  /** Shown instead of the count's meaning when it is 0. */
  emptyText?: string;
  /** Link to the page handling these items; "soon" when that page doesn't exist yet. */
  action?: { href: string; label: string } | "soon";
  className?: string;
}

/** One "À traiter" card: a count and where to handle it. */
export function CountCard({ icon: Icon, tone, count, label, emptyText, action, className }: CountCardProps) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <span className={cn("flex size-10 items-center justify-center rounded-xl", tone)}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          {action === "soon" && <SoonBadge />}
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight tabular-nums">{count}</p>
          <p className="text-sm text-muted-foreground">{count === 0 && emptyText ? emptyText : label}</p>
        </div>
        {action && action !== "soon" && (
          <Button asChild variant="ghost" size="sm" className="mt-auto -ml-2 w-fit rounded-lg text-primary hover:text-primary">
            <Link href={action.href}>
              {action.label}
              <LinkPendingIcon className="size-4">
                <ArrowRight className="size-4" aria-hidden="true" />
              </LinkPendingIcon>
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** A create action whose page doesn't exist yet. */
export function SoonShortcut({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <Button variant="outline" className="h-10 rounded-xl" disabled>
      <Icon aria-hidden="true" /> {label}
      <SoonBadge className="ml-1" />
    </Button>
  );
}
