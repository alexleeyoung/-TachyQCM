"use client";

import { ClipboardList, Grid3x3, MessageSquarePlus, Table2 } from "lucide-react";
import { useState } from "react";

import { CoverageGrid } from "@/components/admin/exams/CoverageGrid";
import { ExamTable } from "@/components/admin/exams/ExamTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { AssignedExamList } from "@/components/work/AssignedExamList";
import { RequestExamDialog, type ExamRequestPrefill } from "@/components/work/requests/RequestDialogs";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EXAM_SORT_LABELS, EXAM_SORTS } from "@/lib/admin/exams";
import { TABLE_KEYS, type EditorExamsView } from "@/lib/work/paths";
import type { AdminExamPage, AdminExamRow, ExamCoverage, ExamFormOptions } from "@/types/admin-exams";

type EditorExamsBrowserProps = {
  faculty: string;
  viewerId: string;
  options: ExamFormOptions;
  now: number;
  /** The view without `?view=` (À saisir when something is assigned to the viewer). */
  defaultView: EditorExamsView;
  /** Open assignments, for the toggle's count. */
  assignedOpen: number;
} & (
  | { view: "assigned"; assigned: AdminExamRow[] }
  | { view: "table"; page: AdminExamPage; size: number }
  | { view: "coverage"; coverage: ExamCoverage | null }
);

/**
 * Workspace exam picker: the exams assigned to the viewer (T1), the admin table and the
 * coverage grid read-only (no create / edit / delete); a missing exam is asked of an admin (T3).
 */
export function EditorExamsBrowser(props: EditorExamsBrowserProps) {
  const { setParams } = useTableParams();
  const [requesting, setRequesting] = useState<ExamRequestPrefill | null>(null);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          value={props.view}
          // Each view starts clean (filters belong to the table; a filter in the URL would keep the table open)
          onValueChange={(v) => v && setParams({ ...Object.fromEntries(TABLE_KEYS.map((k) => [k, null])), view: v === props.defaultView ? null : v })}
          aria-label="Affichage"
        >
          <ToggleGroupItem value="assigned" className="gap-1.5 px-3">
            <ClipboardList aria-hidden="true" /> À saisir
            {props.assignedOpen > 0 && <span className="text-xs font-semibold text-primary tabular-nums">{props.assignedOpen}</span>}
          </ToggleGroupItem>
          <ToggleGroupItem value="table" className="gap-1.5 px-3">
            <Table2 aria-hidden="true" /> Tableau
          </ToggleGroupItem>
          <ToggleGroupItem value="coverage" className="gap-1.5 px-3">
            <Grid3x3 aria-hidden="true" /> Couverture
          </ToggleGroupItem>
        </ToggleGroup>
        <Button variant="outline" className="h-9" onClick={() => setRequesting({})}>
          <MessageSquarePlus /> Demander un examen
        </Button>
      </div>

      {props.view === "assigned" ? (
        <AssignedExamList faculty={props.faculty} exams={props.assigned} now={props.now} />
      ) : props.view === "table" ? (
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
              { key: "assignment", label: "Attribution", options: props.page.options.assignment },
            ]}
            extraKeys={["examYear", "period"]}
            sorts={EXAM_SORTS.map((value) => ({ value, label: EXAM_SORT_LABELS[value] }))}
            defaultSort="recent"
          />
          <ExamTable rows={props.page.rows} totalAll={props.page.totalAll} now={props.now} viewerId={props.viewerId} />
          {props.page.total > 0 && <Pagination total={props.page.total} window={props.page.window} size={props.size} />}
        </>
      ) : props.coverage ? (
        <CoverageGrid coverage={props.coverage} options={props.options} onRequest={setRequesting} />
      ) : (
        <p className="text-sm text-muted-foreground">Aucun module dans cette faculté pour l&apos;instant. Un admin doit d&apos;abord les créer.</p>
      )}

      <RequestExamDialog faculty={props.faculty} options={props.options} prefill={requesting} onClose={() => setRequesting(null)} />
    </div>
  );
}
