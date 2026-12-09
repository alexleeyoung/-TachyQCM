"use client";

import { Grid3x3, Table2 } from "lucide-react";

import { CoverageGrid } from "@/components/admin/exams/CoverageGrid";
import { ExamTable } from "@/components/admin/exams/ExamTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EXAM_SORT_LABELS, EXAM_SORTS, type ExamsView } from "@/lib/admin/exams";
import type { AdminExamPage, ExamCoverage, ExamFormOptions } from "@/types/admin-exams";

type EditorExamsBrowserProps = {
  options: ExamFormOptions;
  now: number;
} & ({ view: "table"; page: AdminExamPage; size: number } | { view: "coverage"; coverage: ExamCoverage | null });

/** Workspace exam picker: the admin table and coverage grid, read-only (no create / edit / delete). */
export function EditorExamsBrowser(props: EditorExamsBrowserProps) {
  const { setParams } = useTableParams();
  return (
    <div className="grid gap-4">
      <ToggleGroup
        type="single"
        variant="outline"
        value={props.view}
        onValueChange={(v) => v && setParams({ view: (v as ExamsView) === "table" ? null : v })}
        aria-label="Affichage"
        className="justify-self-start"
      >
        <ToggleGroupItem value="table" className="gap-1.5 px-3">
          <Table2 aria-hidden="true" /> Tableau
        </ToggleGroupItem>
        <ToggleGroupItem value="coverage" className="gap-1.5 px-3">
          <Grid3x3 aria-hidden="true" /> Couverture
        </ToggleGroupItem>
      </ToggleGroup>

      {props.view === "table" ? (
        <>
          <TableToolbar
            searchLabel="Rechercher un examen"
            searchPlaceholder="Module, type, année…"
            filters={[
              { key: "mine", label: "Mes examens", options: [{ value: "1", label: "Mes examens", count: props.page.mineAll ?? 0 }] },
              { key: "studyYear", label: "Niveau", options: props.page.options.studyYear },
              { key: "module", label: "Module", options: props.page.options.module },
              { key: "kind", label: "Type", options: props.page.options.kind },
              { key: "content", label: "Contenu", options: props.page.options.content },
            ]}
            extraKeys={["examYear", "period"]}
            sorts={EXAM_SORTS.map((value) => ({ value, label: EXAM_SORT_LABELS[value] }))}
            defaultSort="recent"
          />
          <ExamTable rows={props.page.rows} totalAll={props.page.totalAll} now={props.now} />
          {props.page.total > 0 && <Pagination total={props.page.total} window={props.page.window} size={props.size} />}
        </>
      ) : props.coverage ? (
        <CoverageGrid coverage={props.coverage} options={props.options} />
      ) : (
        <p className="text-sm text-muted-foreground">Aucun module dans cette faculté pour l&apos;instant. Un admin doit d&apos;abord les créer.</p>
      )}
    </div>
  );
}
