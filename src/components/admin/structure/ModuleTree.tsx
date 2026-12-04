"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { createModuleAction } from "@/actions/admin/modules";
import { ReorderButtons } from "@/components/admin/kit/RowControls";
import { InlineNameInput } from "@/components/admin/structure/InlineNameInput";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { MoveDirection } from "@/lib/admin/reorder";
import { cn } from "@/lib/utils";
import type { AdminModule, AdminYearChip } from "@/types/admin-structure";

interface ModuleTreeProps {
  year: AdminYearChip;
  modules: AdminModule[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove: (module: AdminModule, direction: MoveDirection) => void;
  /** Called with the new module's id so it opens at once. */
  onCreated: (id: string) => void;
}

/** Left pane: the year's modules in order, with their counts; click opens a module. */
export function ModuleTree({ year, modules, selectedId, onSelect, onMove, onCreated }: ModuleTreeProps) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { slug: faculty } = useFaculty();

  function create(name: string) {
    startTransition(async () => {
      const result = await createModuleAction({ faculty, facultyYearId: year.id, name });
      if (!result.success) return setError(result.fieldErrors?.name?.[0] ?? result.error);
      toast.success(`Module « ${name.trim()} » créé.`);
      setError(null);
      setAdding(false);
      onCreated(result.data.id);
    });
  }

  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Modules · {year.name}</h2>
        <Button size="sm" variant="outline" onClick={() => setAdding(true)} disabled={adding}>
          <Plus /> Module
        </Button>
      </div>

      {adding && (
        <InlineNameInput
          label="Nom du nouveau module"
          placeholder="Cardiologie"
          maxLength={60}
          pending={pending}
          error={error}
          onSave={create}
          onCancel={() => {
            setAdding(false);
            setError(null);
          }}
          className="border-b px-3 py-2"
        />
      )}

      {modules.length === 0 && !adding ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Aucun module pour {year.name}. Crée le premier.</p>
      ) : (
        <ul aria-label={`Modules de ${year.name}`} className="divide-y">
          {modules.map((m, i) => {
            const selected = m.id === selectedId;
            return (
              <li key={m.id} className={cn("flex items-center gap-1 pr-2 pl-1", selected && "bg-primary/8")}>
                <ReorderButtons name={m.name} isFirst={i === 0} isLast={i === modules.length - 1} onMove={(d) => onMove(m, d)} />
                <button
                  type="button"
                  onClick={() => onSelect(m.id)}
                  aria-current={selected ? "true" : undefined}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className={cn("min-w-0 flex-1 truncate text-sm", selected && "font-semibold text-primary")}>{m.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums" aria-label={`${m.coursesCount} cours, ${m.publishedCount} questions publiées`}>
                    {m.coursesCount} · {m.publishedCount}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">Cours · questions publiées</p>
    </Card>
  );
}
