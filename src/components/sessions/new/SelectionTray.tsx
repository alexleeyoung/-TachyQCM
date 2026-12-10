"use client";

import { Eraser, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { moduleDot } from "@/components/sessions/new/module-style";
import { TRAY_LIMIT, traySummary } from "@/lib/sessions/course-picker";
import { cn } from "@/lib/utils";
import type { BuilderModule } from "@/types/session";

interface SelectionTrayProps {
  modules: BuilderModule[];
  moduleIndex: Map<string, number>;
  selected: string[];
  onRemove: (courseId: string) => void;
  /** Unticks every course of a module (its "tous les cours" chip). */
  onRemoveModule: (moduleId: string) => void;
  onClear: () => void;
  className?: string;
}

/** "Ma sélection": chosen courses by module (whole modules as one chip, long groups folded). */
export function SelectionTray({ modules, moduleIndex, selected, onRemove, onRemoveModule, onClear, className }: SelectionTrayProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const groups = traySummary(modules, selected, expanded);

  return (
    <section aria-label="Ma sélection" className={cn("grid gap-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">
          Ma sélection{" "}
          <span className="tabular-nums normal-case">
            · {selected.length} cours
          </span>
        </p>
        <Button
          variant="ghost"
          size="xs"
          className="text-muted-foreground hover:text-destructive"
          onClick={onClear}
          disabled={selected.length === 0}
        >
          <Eraser aria-hidden="true" />
          Effacer tous les cours
        </Button>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-xl border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          Aucun cours choisi pour l&apos;instant.
        </p>
      ) : (
        <ul className="grid gap-3" aria-live="polite">
          {groups.map(({ module, full, courses, shown, hidden }) => (
            <li key={module.id} className="grid gap-1.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className={cn("size-1.5 rounded-full", moduleDot(moduleIndex.get(module.id) ?? 0))} aria-hidden="true" />
                {module.name}
                {!full && <span className="tabular-nums">· {courses.length}</span>}
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {full ? (
                  <TrayChip label={`Tous les cours (${courses.length})`} removeLabel={`Retirer tous les cours de ${module.name}`} onRemove={() => onRemoveModule(module.id)} />
                ) : (
                  shown.map((course) => (
                    <TrayChip key={course.id} label={course.name} removeLabel={`Retirer ${course.name}`} onRemove={() => onRemove(course.id)} />
                  ))
                )}
                {!full && (hidden > 0 || (expanded.has(module.id) && courses.length > TRAY_LIMIT)) && (
                  <li>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="h-7 rounded-full text-xs text-muted-foreground"
                      onClick={() =>
                        setExpanded((prev) => {
                          const next = new Set(prev);
                          if (next.has(module.id)) next.delete(module.id);
                          else next.add(module.id);
                          return next;
                        })
                      }
                    >
                      {hidden > 0 ? `+ ${hidden} autre${hidden > 1 ? "s" : ""}` : "Réduire"}
                    </Button>
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TrayChip({ label, removeLabel, onRemove }: { label: string; removeLabel: string; onRemove: () => void }) {
  return (
    <li className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-secondary pr-0.5 pl-2.5 text-xs font-medium motion-safe:animate-pop-in">
      <span className="truncate">{label}</span>
      <Button
        variant="ghost"
        size="icon-xs"
        className="rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
        onClick={onRemove}
        aria-label={removeLabel}
      >
        <X aria-hidden="true" />
      </Button>
    </li>
  );
}
