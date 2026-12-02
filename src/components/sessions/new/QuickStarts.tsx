"use client";

import { History, Target, Zap, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface QuickStart {
  key: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tile: string;
  onApply: () => void;
}

/** One-tap starters: they fill the form, the student can still edit before starting. */
export function QuickStarts({ items }: { items: QuickStart[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Démarrages rapides" className="grid gap-2 sm:grid-cols-3 motion-safe:animate-rise-in">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={item.onApply}
          className="group flex items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-card transition-[translate,box-shadow,border-color] duration-200 outline-none hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-card-hover focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:hover:translate-y-0 dark:shadow-none"
        >
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl ring-1", item.tile)}>
            <item.icon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{item.title}</span>
            <span className="block truncate text-xs text-muted-foreground">{item.description}</span>
          </span>
        </button>
      ))}
    </section>
  );
}

export const QUICK_START_STYLE: Record<"express" | "mistakes" | "last", { icon: LucideIcon; tile: string }> = {
  express: { icon: Zap, tile: "bg-qroc/12 text-qroc ring-qroc/20" },
  mistakes: { icon: Target, tile: "bg-wrong/12 text-wrong ring-wrong/20" },
  last: { icon: History, tile: "bg-qcm/12 text-qcm ring-qcm/20" },
};
