"use client";

import { Check, Layers } from "lucide-react";

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { BuilderSection } from "@/components/sessions/new/BuilderSection";
import { moduleTile } from "@/components/sessions/new/module-style";
import { cn } from "@/lib/utils";
import type { BuilderModule } from "@/types/session";

interface ModulePickerProps {
  modules: BuilderModule[];
  selected: string[];
  onToggle: (moduleId: string) => void;
}

export function ModulePicker({ modules, selected, onToggle }: ModulePickerProps) {
  return (
    <BuilderSection
      step={1}
      title="Modules"
      description="Choisis un ou plusieurs modules : leurs cours s'affichent juste en dessous."
      action={
        selected.length > 0 && (
          <span className="text-sm font-medium text-muted-foreground tabular-nums">
            {selected.length} choisi{selected.length > 1 ? "s" : ""}
          </span>
        )
      }
    >
      {modules.length === 0 ? (
        <Empty className="border border-dashed py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers />
            </EmptyMedia>
            <EmptyTitle>Aucun module pour cette année</EmptyTitle>
            <EmptyDescription>Les modules apparaîtront ici dès que leurs questions seront publiées.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {modules.map((module, index) => {
            const isSelected = selected.includes(module.id);
            return (
              <li key={module.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggle(module.id)}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-xl border bg-background p-3 text-left transition-[border-color,background-color,box-shadow] duration-150 outline-none hover:border-foreground/20 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/20",
                    isSelected && "border-primary/50 bg-primary/5 shadow-xs hover:border-primary/60 hover:bg-primary/8 dark:bg-primary/10",
                  )}
                >
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg ring-1", moduleTile(index))}>
                    <Layers className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{module.name}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {module.questionsCount} questions · {module.courses.length} cours
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
                      isSelected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                    )}
                  >
                    {isSelected && <Check className="size-3.5 motion-safe:animate-pop-in" strokeWidth={3} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </BuilderSection>
  );
}
