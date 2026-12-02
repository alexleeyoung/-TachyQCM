import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface BuilderSectionProps {
  step: number;
  title: string;
  description?: string;
  /** Right side of the header (counter, buttons). */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** One numbered step of the builder: "① Modules", "② Cours", "③ Filtres". */
export function BuilderSection({ step, title, description, action, className, children }: BuilderSectionProps) {
  const headingId = `builder-step-${step}`;
  return (
    <Card aria-labelledby={headingId} role="region" className={cn("motion-safe:animate-rise-in", className)}>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary tabular-nums ring-1 ring-primary/15"
            >
              {step}
            </span>
            <div className="min-w-0">
              <h2 id={headingId} className="text-base font-semibold tracking-tight">
                {title}
              </h2>
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
          </div>
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
