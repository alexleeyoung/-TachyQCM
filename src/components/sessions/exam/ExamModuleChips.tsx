"use client";

import { Layers } from "lucide-react";

import { FacetChip } from "@/components/sessions/exam/FacetChip";
import { moduleDot } from "@/components/sessions/new/module-style";
import { cn } from "@/lib/utils";
import type { CatalogModule } from "@/types/session";

interface ExamModuleChipsProps {
  modules: CatalogModule[];
  /** Exams per module under the other filters and the search. */
  counts: Map<string, number>;
  selected: string[];
  onToggle: (moduleId: string) => void;
  onAll: () => void;
}

/** "Tous" + one chip per module. Multi-select; none = every module. Scrolls sideways on phones. */
export function ExamModuleChips({ modules, counts, selected, onToggle, onAll }: ExamModuleChipsProps) {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return (
    <section aria-label="Modules" className="grid gap-2 motion-safe:animate-rise-in">
      <p className="eyebrow">Modules</p>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <li className="shrink-0">
          <FacetChip pressed={selected.length === 0} onClick={onAll} count={total}>
            <Layers className="size-3.5" aria-hidden="true" />
            Tous
          </FacetChip>
        </li>
        {modules.map((module) => (
          <li key={module.id} className="shrink-0">
            <FacetChip pressed={selected.includes(module.id)} onClick={() => onToggle(module.id)} count={counts.get(module.id) ?? 0}>
              <span className={cn("size-2 rounded-full", moduleDot(module.index))} aria-hidden="true" />
              {module.name}
            </FacetChip>
          </li>
        ))}
      </ul>
    </section>
  );
}
