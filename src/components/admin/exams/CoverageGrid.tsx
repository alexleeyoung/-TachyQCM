"use client";

import Link from "next/link";
import { Plus } from "lucide-react";

import { useTableParams } from "@/components/admin/kit/use-table-params";
import { Spinner } from "@/components/shared/Spinner";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { examAdminLabel } from "@/lib/admin/exams";
import { periodLabel, type ExamPeriod } from "@/lib/sessions/exams";
import type { ExamCoverage, ExamFormOptions } from "@/types/admin-exams";

interface CoverageGridProps {
  coverage: ExamCoverage;
  options: ExamFormOptions;
  onCreate: (prefill: { moduleId: string; sourceId: string; examYear: number; period: ExamPeriod }) => void;
}

/** One module and one source: which exams exist per year and period, "+" to create the missing ones. */
export function CoverageGrid({ coverage, options, onCreate }: CoverageGridProps) {
  const { setParams, pending } = useTableParams();
  const { module, grid, sourceId } = coverage;
  const sourceName = coverage.sources.find((s) => s.id === sourceId)?.name ?? "";

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={module.id} onValueChange={(v) => setParams({ module: v, source: null })}>
          <SelectTrigger className="h-9 w-full rounded-lg bg-card sm:w-72" aria-label="Module">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.years.map((y) => {
              const mods = options.modules.filter((m) => m.studyYearId === y.id);
              if (mods.length === 0) return null;
              return (
                <SelectGroup key={y.id}>
                  <SelectLabel>{y.name}</SelectLabel>
                  {mods.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              );
            })}
          </SelectContent>
        </Select>
        {sourceId && (
          <Select value={sourceId} onValueChange={(v) => setParams({ source: v })}>
            <SelectTrigger className="h-9 w-full rounded-lg bg-card sm:w-64" aria-label="Source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {coverage.sources.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                  <span className="text-xs text-muted-foreground tabular-nums">{s.examsCount > 0 ? ` · ${s.examsCount}` : ""}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {pending && <Spinner className="size-4 text-muted-foreground" />}
      </div>

      {!sourceId ? (
        <p className="text-sm text-muted-foreground">Crée d&apos;abord une source dans Structure › Sources.</p>
      ) : (
        <Card className="gap-0 overflow-x-auto py-0">
          <table className="w-full min-w-[34rem] border-collapse text-sm" aria-label={`Couverture de ${module.name}, ${sourceName}`}>
            <caption className="sr-only">
              Examens de {module.name} ({module.studyYearName}) pour {sourceName}, par année et par période. Les cases vides permettent de créer
              l&apos;examen.
            </caption>
            <thead className="bg-muted/60">
              <tr>
                <th scope="col" className="h-10 px-3 text-left text-xs font-medium">
                  {module.name}
                </th>
                {grid.periods.map((p) => (
                  <th key={p} scope="col" className="h-10 px-2 text-center text-xs font-medium">
                    {periodLabel(p)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((row) => (
                <tr key={row.year} className="border-t">
                  <th scope="row" className="h-11 px-3 text-left font-medium tabular-nums">
                    {row.year}
                  </th>
                  {row.cells.map((cell) => {
                    const label = examAdminLabel({ moduleName: module.name, examYear: row.year, period: cell.period });
                    return (
                      <td key={cell.period} className="p-1 text-center">
                        {cell.exam ? (
                          <Link
                            href={`/admin/exams/${cell.exam.id}`}
                            aria-label={`${label} : ${cell.exam.published} publiées, ${cell.exam.drafts} brouillons`}
                            className="flex h-9 items-center justify-center gap-1 rounded-md bg-primary/8 font-semibold tabular-nums hover:bg-primary/15"
                          >
                            {cell.exam.published}
                            {cell.exam.drafts > 0 && (
                              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">+{cell.exam.drafts}</span>
                            )}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCreate({ moduleId: module.id, sourceId, examYear: row.year, period: cell.period })}
                            aria-label={`Créer ${label}`}
                            className="flex h-9 w-full items-center justify-center rounded-md border border-dashed text-muted-foreground/60 hover:border-primary/50 hover:text-primary"
                          >
                            <Plus className="size-4" aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        Chiffre = questions publiées, <span className="text-amber-700 dark:text-amber-400">+n</span> = brouillons. Une case vide crée l&apos;examen.
      </p>
    </div>
  );
}
