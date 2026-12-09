"use client";

import { Grid3x3, Plus, Table2 } from "lucide-react";
import { useState } from "react";

import { CoverageGrid } from "@/components/admin/exams/CoverageGrid";
import { ExamBlockedDelete, ExamDeleteDialog, examUsage, type ExamBlocked } from "@/components/admin/exams/ExamDeleteDialog";
import { ExamFormSheet, type ExamSheetTarget } from "@/components/admin/exams/ExamFormSheet";
import { ExamTable } from "@/components/admin/exams/ExamTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EXAM_SORT_LABELS, EXAM_SORTS, examAdminLabel, type ExamsView } from "@/lib/admin/exams";
import type { AdminExamPage, AdminExamRow, ExamCoverage, ExamFormOptions } from "@/types/admin-exams";

type ExamsWorkbenchProps = {
  options: ExamFormOptions;
  now: number;
} & ({ view: "table"; page: AdminExamPage; size: number } | { view: "coverage"; coverage: ExamCoverage | null });

/** The exam list or the coverage grid, with the create / edit sheet and the delete flow. */
export function ExamsWorkbench(props: ExamsWorkbenchProps) {
  const { setParams } = useTableParams();
  const [sheet, setSheet] = useState<ExamSheetTarget | null>(null);
  const [deleting, setDeleting] = useState<AdminExamRow | null>(null);
  const [blocked, setBlocked] = useState<ExamBlocked | null>(null);

  function askDelete(exam: AdminExamRow) {
    setBlocked(null);
    const usage = examUsage(exam);
    if (usage.questions > 0 || usage.cases > 0) return setBlocked({ id: exam.id, label: examAdminLabel(exam), sessions: 0, ...usage });
    setDeleting(exam);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          value={props.view}
          onValueChange={(v) => v && setParams({ view: (v as ExamsView) === "table" ? null : v })}
          aria-label="Affichage"
        >
          <ToggleGroupItem value="table" className="gap-1.5 px-3">
            <Table2 aria-hidden="true" /> Tableau
          </ToggleGroupItem>
          <ToggleGroupItem value="coverage" className="gap-1.5 px-3">
            <Grid3x3 aria-hidden="true" /> Couverture
          </ToggleGroupItem>
        </ToggleGroup>
        <Button className="h-9" onClick={() => setSheet({ mode: "create" })}>
          <Plus /> Nouvel examen
        </Button>
      </div>

      {props.view === "table" ? (
        <>
          <TableToolbar
            searchLabel="Rechercher un examen"
            searchPlaceholder="Module, type, année…"
            filters={[
              { key: "studyYear", label: "Année d'étude", options: props.page.options.studyYear },
              { key: "module", label: "Module", options: props.page.options.module },
              { key: "kind", label: "Type", options: props.page.options.kind },
              { key: "examYear", label: "Année d'examen", options: props.page.options.examYear },
              { key: "period", label: "Période", options: props.page.options.period },
              { key: "content", label: "Contenu", options: props.page.options.content },
              { key: "assignment", label: "Attribution", options: props.page.options.assignment },
            ]}
            sorts={EXAM_SORTS.map((value) => ({ value, label: EXAM_SORT_LABELS[value] }))}
            defaultSort="recent"
          />
          {blocked && <ExamBlockedDelete blocked={blocked} />}
          <ExamTable
            rows={props.page.rows}
            totalAll={props.page.totalAll}
            now={props.now}
            manage={{ onEdit: (exam) => setSheet({ mode: "edit", exam }), onDelete: askDelete }}
          />
          {props.page.total > 0 && <Pagination total={props.page.total} window={props.page.window} size={props.size} />}
        </>
      ) : props.coverage ? (
        <CoverageGrid coverage={props.coverage} options={props.options} onCreate={(prefill) => setSheet({ mode: "create", prefill })} />
      ) : (
        <p className="text-sm text-muted-foreground">Aucun module : crée-en un dans Structure › Modules et cours.</p>
      )}

      {sheet && (
        <ExamFormSheet
          key={sheet.mode === "edit" ? sheet.exam.id : JSON.stringify(sheet.prefill ?? {})}
          target={sheet}
          options={props.options}
          onClose={() => setSheet(null)}
        />
      )}

      <ExamDeleteDialog
        exam={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onBlocked={setBlocked}
        onDeleted={() => setDeleting(null)}
      />
    </div>
  );
}
