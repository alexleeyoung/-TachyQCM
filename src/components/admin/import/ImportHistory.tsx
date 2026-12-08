"use client";

import Link from "next/link";
import { Undo2 } from "lucide-react";
import { useState } from "react";

import { UndoImportDialog, type UndoTarget } from "@/components/admin/import/UndoImportDialog";
import { DataTable } from "@/components/admin/kit/DataTable";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { useAdminFacultyPath } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import type { ImportHistoryRow } from "@/types/admin-import";

function rowsLabel(row: ImportHistoryRow): string {
  const base = plural(row.questions, "question");
  return row.skipped > 0 ? `${base} · ${row.skipped} exclue${row.skipped > 1 ? "s" : ""}` : base;
}

function Status({ row }: { row: ImportHistoryRow }) {
  if (row.undoneAt) return <span className="text-sm text-muted-foreground">Annulé</span>;
  return <StatusBadge status={row.published ? "published" : "draft"} />;
}

/** This faculty's imports, newest first, with "Annuler" during 24 h. */
export function ImportHistory({ rows, now }: { rows: ImportHistoryRow[]; now: number }) {
  const adminPath = useAdminFacultyPath();
  const [undoing, setUndoing] = useState<UndoTarget | null>(null);
  const undoButton = (row: ImportHistoryRow) =>
    row.canUndo ? (
      <Button variant="ghost" size="sm" onClick={() => setUndoing({ id: row.id, questions: row.questions, published: row.published })}>
        <Undo2 /> Annuler
      </Button>
    ) : null;

  return (
    <section aria-labelledby="import-history" className="grid gap-3">
      <h2 id="import-history" className="text-lg font-semibold">
        Historique
      </h2>
      <DataTable
        label="Imports de la faculté"
        rows={rows}
        getRowId={(r) => r.id}
        columns={[
          { key: "date", header: "Date", cell: (r) => <RelativeTime iso={r.createdAt} now={now} /> },
          {
            key: "exam",
            header: "Examen",
            cell: (r) => (
              <Link href={adminPath(`/exams/${r.examId}`)} className="font-medium hover:underline">
                {r.examLabel}
              </Link>
            ),
          },
          { key: "file", header: "Fichier", cell: (r) => <span className="line-clamp-1 break-all text-muted-foreground">{r.fileName}</span> },
          { key: "rows", header: "Lignes", cell: (r) => rowsLabel(r) },
          { key: "author", header: "Auteur", cell: (r) => r.authorName ?? "—" },
          { key: "status", header: "Statut", cell: (r) => <Status row={r} /> },
        ]}
        mobileCard={(r) => ({
          title: r.examLabel,
          meta: [`${rowsLabel(r)} · ${r.fileName}`, r.undoneAt ? "Annulé" : r.published ? "Publiées" : "En brouillon"],
        })}
        rowActions={undoButton}
        empty={{ title: "Aucun import", description: "Les fichiers importés dans cette faculté apparaîtront ici." }}
      />
      <UndoImportDialog target={undoing} onClose={() => setUndoing(null)} />
    </section>
  );
}
