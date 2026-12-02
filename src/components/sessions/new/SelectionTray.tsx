"use client";

import { Eraser, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { moduleDot } from "@/components/sessions/new/module-style";
import { cn } from "@/lib/utils";
import type { BuilderModule } from "@/types/session";

interface SelectionTrayProps {
  modules: BuilderModule[];
  moduleIndex: Map<string, number>;
  selected: string[];
  onRemove: (courseId: string) => void;
  onClear: () => void;
  className?: string;
}

/** "Ma sélection": every chosen course, grouped by module, removable one by one. */
export function SelectionTray({ modules, moduleIndex, selected, onRemove, onClear, className }: SelectionTrayProps) {
  const picked = new Set(selected);
  const groups = modules
    .map((m) => ({ module: m, courses: m.courses.filter((c) => picked.has(c.id)) }))
    .filter((g) => g.courses.length > 0);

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
          {groups.map(({ module, courses }) => (
            <li key={module.id} className="grid gap-1.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className={cn("size-1.5 rounded-full", moduleDot(moduleIndex.get(module.id) ?? 0))} aria-hidden="true" />
                {module.name}
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {courses.map((course) => (
                  <li
                    key={course.id}
                    className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-secondary pr-0.5 pl-2.5 text-xs font-medium motion-safe:animate-pop-in"
                  >
                    <span className="truncate">{course.name}</span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
                      onClick={() => onRemove(course.id)}
                      aria-label={`Retirer ${course.name}`}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
