"use client";

import { Check, Layers } from "lucide-react";
import type { ReactNode } from "react";

import { moduleDot } from "@/components/sessions/new/module-style";
import { cn } from "@/lib/utils";
import type { CatalogModule } from "@/types/session";

interface ExamModuleChipsProps {
  modules: CatalogModule[];
  examCounts: Map<string, number>;
  selected: string[];
  onToggle: (moduleId: string) => void;
  onAll: () => void;
}

/** "Tous" + one chip per module. Multi-select; none = every module. Scrolls sideways on phones. */
export function ExamModuleChips({ modules, examCounts, selected, onToggle, onAll }: ExamModuleChipsProps) {
  const total = [...examCounts.values()].reduce((a, b) => a + b, 0);
  return (
    <section aria-label="Modules" className="grid gap-2 motion-safe:animate-rise-in">
      <p className="eyebrow">Modules</p>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <li className="shrink-0">
          <Chip pressed={selected.length === 0} onClick={onAll} count={total}>
            <Layers className="size-3.5" aria-hidden="true" />
            Tous
          </Chip>
        </li>
        {modules.map((module) => (
          <li key={module.id} className="shrink-0">
            <Chip pressed={selected.includes(module.id)} onClick={() => onToggle(module.id)} count={examCounts.get(module.id) ?? 0}>
              <span className={cn("size-2 rounded-full", moduleDot(module.index))} aria-hidden="true" />
              {module.name}
            </Chip>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chip({ pressed, onClick, count, children }: { pressed: boolean; onClick: () => void; count: number; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        // relative: keeps the sr-only count inside the scrolling row (else it widens the page)
        "relative inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        pressed && "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15",
      )}
    >
      {pressed && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
      {children}
      <span className={cn("text-xs tabular-nums", pressed ? "text-primary/80" : "text-muted-foreground")}>
        {count}
        <span className="sr-only"> examens</span>
      </span>
    </button>
  );
}
