"use client";

import { AlertTriangle, CircleX, FileSpreadsheet, Plus } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { checkImportRowsAction, commitImportAction } from "@/actions/admin/import";
import { createCoursesAction } from "@/actions/admin/modules";
import { PreviewRow } from "@/components/admin/import/PreviewRow";
import { RowEditor } from "@/components/admin/import/RowEditor";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { nameKey } from "@/lib/admin/courses";
import type { RowCells } from "@/lib/admin/import/parse";
import { hasError, type CheckedRow, type CheckInput } from "@/lib/admin/import/validate";
import { plural } from "@/lib/format";
import type { CommitImportResult, ImportExamOption, ImportFilePreview, ImportPreview } from "@/types/admin-import";

type RowFilter = "all" | "errors" | "warnings" | "excluded";

/** Rows drawn at first (and per "Afficher plus"): a 500-row file stays fluid. */
const PAGE = 100;

interface PreviewStepProps {
  initial: ImportFilePreview;
  exam: ImportExamOption | null;
  canPublish: boolean;
  canCreateCourse: boolean;
  onCancel: () => void;
  onDone: (result: CommitImportResult) => void;
}

function inputsOf(rows: readonly CheckedRow[]): CheckInput[] {
  return rows.map((r) => ({ line: r.line, cells: r.cells, excluded: r.excluded }));
}

function matches(row: CheckedRow, filter: RowFilter): boolean {
  if (filter === "excluded") return row.excluded;
  if (row.excluded) return filter === "all";
  if (filter === "errors") return hasError(row);
  if (filter === "warnings") return row.issues.some((i) => i.level === "warning");
  return true;
}

/** Unknown course names of the included rows, with how many rows use each. */
function unknownCourses(rows: readonly CheckedRow[]): { name: string; rows: number }[] {
  const byKey = new Map<string, { name: string; rows: number }>();
  for (const row of rows) {
    if (row.excluded) continue;
    for (const issue of row.issues) {
      if (!issue.unknownCourse) continue;
      const key = nameKey(issue.unknownCourse);
      const entry = byKey.get(key) ?? { name: issue.unknownCourse, rows: 0 };
      entry.rows++;
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()];
}

/** ③ Every row as it will be saved; fix or exclude the wrong ones, then import. */
export function PreviewStep({ initial, exam, canPublish, canCreateCourse, onCancel, onDone }: PreviewStepProps) {
  const { slug: faculty } = useFaculty();
  const [preview, setPreview] = useState<ImportPreview>(initial);
  const [filter, setFilter] = useState<RowFilter>(initial.summary.errors > 0 ? "errors" : "all");
  const [editing, setEditing] = useState<number | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [pending, startTransition] = useTransition();
  const [committing, setCommitting] = useState<"draft" | "review" | "publish" | null>(null);
  const { summary } = preview;
  const unknown = useMemo(() => unknownCourses(preview.rows), [preview.rows]);
  const visible = preview.rows.filter((r) => matches(r, filter));
  const ready = summary.errors === 0 && summary.valid > 0;

  function recheck(rows: CheckInput[], after?: () => void) {
    startTransition(async () => {
      const result = await checkImportRowsAction({ faculty, examId: preview.examId, rows });
      if (!result.success) return void toast.error(result.error);
      setPreview(result.data);
      after?.();
    });
  }

  function update(line: number, change: (row: CheckInput) => CheckInput, after?: () => void) {
    recheck(
      inputsOf(preview.rows).map((r) => (r.line === line ? change(r) : r)),
      after,
    );
  }

  function applyEdit(line: number, cells: RowCells) {
    update(line, (r) => ({ ...r, cells }), () => setEditing(null));
  }

  function excludeErrors() {
    recheck(inputsOf(preview.rows).map((r, i) => (hasError(preview.rows[i]) && !r.excluded ? { ...r, excluded: true } : r)));
    setFilter("all");
  }

  function createCourse(name: string) {
    startTransition(async () => {
      const created = await createCoursesAction({ faculty, moduleId: preview.moduleId, names: [name] });
      if (!created.success) return void toast.error(created.error);
      toast.success(`Cours « ${name} » créé dans ${preview.moduleName}.`);
      const result = await checkImportRowsAction({ faculty, examId: preview.examId, rows: inputsOf(preview.rows) });
      if (result.success) setPreview(result.data);
    });
  }

  function commit(mode: "draft" | "review" | "publish") {
    setCommitting(mode);
    startTransition(async () => {
      const rows = preview.rows.filter((r) => !r.excluded).map((r) => ({ line: r.line, cells: r.cells }));
      const result = await commitImportAction({
        faculty,
        examId: preview.examId,
        fileName: initial.fileName,
        rows,
        skipped: summary.excluded,
        publish: mode === "publish",
        sendToReview: mode === "review",
      });
      setCommitting(null);
      setConfirmPublish(false);
      if (!result.success) return void toast.error(result.error);
      const n = result.data.questions;
      toast.success(`${plural(n, "question")} importée${n > 1 ? "s" : ""}${result.data.sentToReview ? " et envoyée" + (n > 1 ? "s" : "") + " en relecture" : ""}.`);
      onDone(result.data);
    });
  }

  const filters: { value: RowFilter; label: string; count: number }[] = [
    { value: "all", label: "Tout", count: summary.total },
    { value: "errors", label: "Erreurs", count: summary.errors },
    { value: "warnings", label: "Avertissements", count: summary.warnings },
    { value: "excluded", label: "Exclues", count: summary.excluded },
  ];

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="gap-1 border-b py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden="true" /> 3. Vérification · {initial.fileName}
        </CardTitle>
        <CardDescription aria-live="polite">
          <span className="font-medium text-emerald-700 dark:text-emerald-400">{plural(summary.valid, "valide")}</span>
          {" · "}
          <span className={summary.errors > 0 ? "font-medium text-destructive" : undefined}>
            {summary.errors} erreur{summary.errors > 1 ? "s" : ""}
          </span>
          {" · "}
          <span className={summary.warnings > 0 ? "font-medium text-amber-700 dark:text-amber-400" : undefined}>
            {plural(summary.warnings, "avertissement")}
          </span>
          {summary.excluded > 0 && ` · ${summary.excluded} exclue${summary.excluded > 1 ? "s" : ""}`}
          {summary.cases > 0 && ` · ${plural(summary.cases, "cas clinique")}`}
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-3 py-4">
        {initial.headerMessages.map((m, i) => (
          <Alert key={i} className={m.level === "error" ? "border-destructive/40" : "border-amber-500/40 bg-amber-500/5"}>
            <AlertTriangle className={m.level === "error" ? "text-destructive" : "text-amber-600"} aria-hidden="true" />
            <AlertDescription>{m.message}</AlertDescription>
          </Alert>
        ))}

        {unknown.length > 0 && (
          <Alert className="border-destructive/40">
            <CircleX className="text-destructive" aria-hidden="true" />
            <AlertDescription className="grid gap-2">
              <span>
                {unknown.length === 1 ? "Un cours" : `${unknown.length} cours`} absent{unknown.length > 1 ? "s" : ""} du module {preview.moduleName} :{" "}
                {canCreateCourse
                  ? `crée-le${unknown.length > 1 ? "s" : ""}, ou corrige le nom dans les lignes.`
                  : `corrige le nom dans les lignes, ou demande-le${unknown.length > 1 ? "s" : ""} à un admin.`}
              </span>
              <span className="flex flex-wrap gap-2">
                {unknown.map((c) =>
                  canCreateCourse ? (
                    <Button key={c.name} variant="outline" size="sm" className="h-7" disabled={pending} onClick={() => createCourse(c.name)}>
                      <Plus /> {c.name} <span className="text-muted-foreground">({plural(c.rows, "ligne")})</span>
                    </Button>
                  ) : (
                    <span key={c.name} className="rounded-md border px-2 py-0.5 text-xs">
                      {c.name} <span className="text-muted-foreground">({plural(c.rows, "ligne")})</span>
                    </span>
                  ),
                )}
              </span>
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={filter}
            onValueChange={(v) => {
              if (!v) return;
              setFilter(v as RowFilter);
              setShown(PAGE);
            }}
            aria-label="Lignes affichées"
            className="flex-wrap"
          >
            {filters.map((f) => (
              <ToggleGroupItem key={f.value} value={f.value} className="gap-1 px-2.5">
                {f.label} <span className="tabular-nums text-muted-foreground">{f.count}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {summary.errors > 0 && (
            <Button variant="outline" size="sm" onClick={excludeErrors} disabled={pending}>
              Exclure les {plural(summary.errors, "ligne")} en erreur
            </Button>
          )}
        </div>
      </CardContent>

      {visible.length === 0 ? (
        <p className="border-t px-4 py-8 text-center text-sm text-muted-foreground">Aucune ligne ici.</p>
      ) : (
        <ul className="divide-y border-t" aria-busy={pending}>
          {visible.slice(0, shown).map((row) => (
            <PreviewRow
              key={row.line}
              row={row}
              pending={pending}
              onEdit={() => setEditing(editing === row.line ? null : row.line)}
              onToggleExclude={() => update(row.line, (r) => ({ ...r, excluded: !r.excluded }))}
              onCreateCourse={canCreateCourse ? createCourse : undefined}
              editor={
                editing === row.line && !row.excluded ? (
                  <RowEditor
                    cells={row.cells}
                    courseNames={preview.courseNames}
                    pending={pending}
                    onApply={(cells) => applyEdit(row.line, cells)}
                    onCancel={() => setEditing(null)}
                  />
                ) : undefined
              }
            />
          ))}
        </ul>
      )}
      {visible.length > shown && (
        <div className="border-t p-3 text-center">
          <Button variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
            Afficher {Math.min(PAGE, visible.length - shown)} lignes de plus
          </Button>
        </div>
      )}

      <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t bg-card/95 p-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <p className="text-xs text-muted-foreground">
          {ready
            ? `Les questions s'ajoutent à la fin de ${exam?.label ?? "l'examen"}.`
            : summary.errors > 0
              ? "Corrige ou exclus les lignes en erreur pour importer."
              : "Aucune ligne à importer."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Annuler
          </Button>
          {canPublish ? (
            <>
              <Button variant="outline" onClick={() => setConfirmPublish(true)} disabled={!ready || pending}>
                Importer et publier
              </Button>
              <Button onClick={() => commit("draft")} disabled={!ready || pending} loading={committing === "draft"}>
                Importer {plural(summary.valid, "question")} en brouillon
              </Button>
            </>
          ) : (
            // Sub admins: always drafts; an admin publishes them from the review queue
            <>
              <Button variant="outline" onClick={() => commit("draft")} disabled={!ready || pending} loading={committing === "draft"}>
                Garder en brouillon
              </Button>
              <Button onClick={() => commit("review")} disabled={!ready || pending} loading={committing === "review"}>
                <span className="sm:hidden">Envoyer en relecture</span>
                <span className="hidden sm:inline">Importer {plural(summary.valid, "question")} et envoyer en relecture</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmPublish}
        onOpenChange={setConfirmPublish}
        title="Importer et publier ?"
        description={
          <p>
            {plural(summary.valid, "question")} {summary.valid > 1 ? "seront publiées et visibles" : "sera publiée et visible"} par les étudiants de{" "}
            {exam?.studyYearName ?? "cette année"} dès l&apos;import. Tu pourras annuler l&apos;import pendant 24 h tant qu&apos;aucun étudiant n&apos;y a
            répondu.
          </p>
        }
        confirmLabel={`Publier ${plural(summary.valid, "question")}`}
        pending={committing === "publish"}
        onConfirm={() => commit("publish")}
      />
    </Card>
  );
}
