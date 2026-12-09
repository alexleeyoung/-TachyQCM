"use client";

import Link from "next/link";
import { MessageSquarePlus, Plus, UserRound } from "lucide-react";

import { useTableParams } from "@/components/admin/kit/use-table-params";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Spinner } from "@/components/shared/Spinner";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { examAdminLabel } from "@/lib/admin/exams";
import { periodLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { kindLabel, type SourceKind } from "@/lib/sessions/filters";
import { cn } from "@/lib/utils";
import type { ExamCoverage, ExamFormOptions } from "@/types/admin-exams";
import type { ExamAssignee } from "@/types/admin-team";

/** ", attribué à Amine B." / ", terminé par Amine B." (empty when nobody). */
function assigneeText(assignee: ExamAssignee | null | undefined): string {
  if (!assignee) return "";
  return assignee.doneAt ? `, terminé par ${assignee.name}` : `, attribué à ${assignee.name}`;
}

interface CoverageGridProps {
  coverage: ExamCoverage;
  options: ExamFormOptions;
  /** Admins: "+" on an empty cell creates the exam. Left out in the workspace (read-only grid). */
  onCreate?: (prefill: CoveragePrefill) => void;
  /** Workspace: an empty cell asks an admin for the exam ("Demander un examen", T3). */
  onRequest?: (prefill: CoveragePrefill) => void;
}

export interface CoveragePrefill {
  moduleId: string;
  kind: SourceKind;
  examYear: number;
  period: ExamPeriod;
}

/** One module and one exam kind: which exams exist per year and period, "+" to create the missing ones. */
export function CoverageGrid({ coverage, options, onCreate, onRequest }: CoverageGridProps) {
  const { setParams, pending } = useTableParams();
  const { module, grid, kind } = coverage;
  const kindName = kindLabel(kind);
  const { path } = useWorkPaths();

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={module.id} onValueChange={(v) => setParams({ module: v, kind: null })}>
          <SelectTrigger className="h-9 w-full rounded-lg bg-card sm:w-72" aria-label="Module">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.years.map((y) => {
              const mods = options.modules.filter((m) => m.facultyYearId === y.id);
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
        <Select value={kind} onValueChange={(v) => setParams({ kind: v })}>
          <SelectTrigger className="h-9 w-full rounded-lg bg-card sm:w-48" aria-label="Type d'examen">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {coverage.kinds.map((k) => (
              <SelectItem key={k.kind} value={k.kind}>
                {kindLabel(k.kind)}
                <span className="text-xs text-muted-foreground tabular-nums">{k.examsCount > 0 ? ` · ${k.examsCount}` : ""}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {pending && <Spinner className="size-4 text-muted-foreground" />}
      </div>

      <Card className="relative gap-0 overflow-x-auto py-0">
        <table className="w-full min-w-[34rem] border-collapse text-sm" aria-label={`Couverture de ${module.name}, ${kindName}`}>
          <caption className="sr-only">
            Examens de {module.name} ({module.studyYearName}) pour {kindName}, par année et par période. Les cases vides permettent de créer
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
                          href={path(`/exams/${cell.exam.id}`)}
                          aria-label={`${label} : ${cell.exam.published} publiées, ${cell.exam.drafts} brouillons${assigneeText(cell.exam.assignee)}`}
                          title={cell.exam.assignee ? assigneeText(cell.exam.assignee).slice(2) : undefined}
                          className="relative flex h-9 items-center justify-center gap-1 rounded-md bg-primary/8 font-semibold tabular-nums hover:bg-primary/15"
                        >
                          {cell.exam.published}
                          {cell.exam.drafts > 0 && (
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">+{cell.exam.drafts}</span>
                          )}
                          {cell.exam.assignee && (
                            <UserRound
                              className={cn("absolute top-0.5 right-0.5 size-3", cell.exam.assignee.doneAt ? "text-correct" : "text-primary")}
                              aria-hidden="true"
                            />
                          )}
                        </Link>
                      ) : onRequest ? (
                        <button
                          type="button"
                          onClick={() => onRequest({ moduleId: module.id, kind, examYear: row.year, period: cell.period })}
                          aria-label={`Demander ${label} à un admin`}
                          title="Aucun examen · demande-le à un admin"
                          className="flex h-9 w-full items-center justify-center rounded-md border border-dashed text-muted-foreground/60 hover:border-primary/50 hover:text-primary"
                        >
                          <MessageSquarePlus className="size-4" aria-hidden="true" />
                        </button>
                      ) : !onCreate ? (
                        <span
                          title="Aucun examen · demande-le à un admin"
                          className="flex h-9 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground/50"
                        >
                          <span aria-hidden="true">–</span>
                          <span className="sr-only">{label} : aucun examen, demande-le à un admin</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCreate({ moduleId: module.id, kind, examYear: row.year, period: cell.period })}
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
      <p className="text-xs text-muted-foreground">
        Chiffre = questions publiées, <span className="text-amber-700 dark:text-amber-400">+n</span> = brouillons,{" "}
        <UserRound className="inline size-3 text-primary" aria-hidden="true" /> = attribué à un sous-admin.{" "}
        {onCreate ? "Une case vide crée l'examen." : onRequest ? "Une case vide demande l'examen à un admin." : "Une case vide : aucun examen, demande-le à un admin."}
      </p>
    </div>
  );
}
