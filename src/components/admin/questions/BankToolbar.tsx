"use client";

import { CalendarRange, Sparkles } from "lucide-react";
import { useMemo } from "react";

import { TableToolbar, type ToolbarFilter } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  BANK_DATE_KEYS,
  BANK_FLAG_LABELS,
  BANK_FLAGS,
  BANK_SORT_LABELS,
  BANK_SORTS,
  BANK_STATUS_LABELS,
  BANK_STATUSES,
  BANK_TYPE_LABELS,
  BANK_TYPES,
  type BankDateKey,
  type SavedView,
  type SavedViewKey,
} from "@/lib/admin/question-bank";
import { kindLabel, SOURCE_KINDS } from "@/lib/sessions/filters";
import { cn } from "@/lib/utils";
import type { BankOptions } from "@/types/admin-question-bank";

interface BankToolbarProps {
  options: BankOptions;
  views: SavedView[];
  activeView: SavedViewKey | null;
}

/**
 * Search, filters (modules scoped to the chosen levels; courses and exams shown once a
 * module is chosen, they'd be hundreds otherwise), dates and the saved views.
 */
export function BankToolbar({ options, views, activeView }: BankToolbarProps) {
  const { listParam } = useTableParams();
  const levels = listParam("level");
  const modules = listParam("module");

  const filters = useMemo((): ToolbarFilter[] => {
    const scopedModules = levels.length ? options.modules.filter((m) => levels.includes(m.levelId)) : options.modules;
    const inModules = <T extends { moduleId: string }>(list: T[]) => (modules.length ? list.filter((x) => modules.includes(x.moduleId)) : []);
    const all: ToolbarFilter[] = [
      { key: "level", label: "Niveau", options: options.levels },
      { key: "module", label: "Module", options: scopedModules },
      { key: "course", label: "Cours", options: inModules(options.courses) },
      { key: "exam", label: "Examen", options: inModules(options.exams) },
      { key: "kind", label: "Type d'examen", options: SOURCE_KINDS.map((k) => ({ value: k, label: kindLabel(k) })) },
      { key: "type", label: "Type", options: BANK_TYPES.map((t) => ({ value: t, label: BANK_TYPE_LABELS[t] })) },
      { key: "status", label: "Statut", options: BANK_STATUSES.map((s) => ({ value: s, label: BANK_STATUS_LABELS[s] })) },
      { key: "author", label: "Auteur", options: options.authors },
      { key: "flag", label: "Contenu", options: BANK_FLAGS.map((f) => ({ value: f, label: BANK_FLAG_LABELS[f] })) },
    ];
    // A filter with nothing to choose is hidden (courses / exams before a module is chosen)
    return all.filter((f) => f.options.length > 0);
  }, [options, levels, modules]);

  return (
    <div className="grid gap-3">
      <SavedViews views={views} active={activeView} />
      <TableToolbar
        searchLabel="Rechercher une question"
        searchPlaceholder="Énoncé, proposition, ou #id…"
        filters={filters}
        sorts={BANK_SORTS.map((value) => ({ value, label: BANK_SORT_LABELS[value] }))}
        defaultSort="updated"
        extraKeys={[...BANK_DATE_KEYS]}
        stacked
      >
        <DatesPopover />
      </TableToolbar>
    </div>
  );
}

/** One-click filter sets (R6): a click replaces every filter with the view's (the search stays). */
function SavedViews({ views, active }: { views: SavedView[]; active: SavedViewKey | null }) {
  const { setParams, searchParams } = useTableParams();

  function apply(view: SavedView) {
    const kept = ["tab", "size", "q"];
    const clear = Object.fromEntries([...searchParams.keys()].filter((k) => !kept.includes(k)).map((k) => [k, null]));
    setParams(active === view.key ? clear : { ...clear, ...view.params });
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Vues enregistrées">
      <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
      {views.map((view) => (
        <Button
          key={view.key}
          size="sm"
          variant={active === view.key ? "default" : "outline"}
          className={cn("h-7 rounded-full", active !== view.key && "bg-card")}
          aria-pressed={active === view.key}
          onClick={() => apply(view)}
        >
          {view.label}
        </Button>
      ))}
    </div>
  );
}

const DATE_FIELDS: { label: string; from: BankDateKey; to: BankDateKey }[] = [
  { label: "Créée", from: "createdFrom", to: "createdTo" },
  { label: "Modifiée", from: "updatedFrom", to: "updatedTo" },
];

/** Created / updated date ranges (Algiers days, both ends included). */
function DatesPopover() {
  const { searchParams, setParams } = useTableParams();
  const count = BANK_DATE_KEYS.filter((k) => searchParams.get(k)).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 rounded-lg bg-card">
          <CalendarRange aria-hidden="true" /> Dates
          {count > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-5 min-w-5 px-1 tabular-nums">
              {count}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-72 gap-4">
        {DATE_FIELDS.map((field) => (
          <fieldset key={field.label} className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{field.label}</legend>
            <div className="grid grid-cols-2 gap-2">
              {([field.from, field.to] as const).map((key) => (
                <div key={key} className="grid gap-1">
                  <Label htmlFor={`bank-${key}`} className="text-xs font-normal text-muted-foreground">
                    {key === field.from ? "Du" : "Au"}
                  </Label>
                  <Input
                    id={`bank-${key}`}
                    type="date"
                    className="h-8 px-2 text-sm"
                    value={searchParams.get(key) ?? ""}
                    onChange={(e) => setParams({ [key]: e.target.value || null })}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ))}
        {count > 0 && (
          <Button variant="link" size="sm" className="h-auto justify-self-start px-0" onClick={() => setParams(Object.fromEntries(BANK_DATE_KEYS.map((k) => [k, null])))}>
            Effacer les dates
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
