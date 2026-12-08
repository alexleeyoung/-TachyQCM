"use client";

import { RotateCcw } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { restoreQuestionAction } from "@/actions/admin/question-bank";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { BankStatusBadge, QuestionTypeBadge } from "@/components/admin/questions/BankBadges";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import type { BankPage, BankRow } from "@/types/admin-question-bank";

/**
 * Tab "Corbeille": soft-deleted questions, newest deletion first, with who deleted them.
 * "Restaurer" puts one back at the end of its exam; nothing here deletes for good
 * (sessions may contain them).
 */
export function TrashTable({ page, size, now }: { page: BankPage; size: number; now: number }) {
  const { slug: faculty } = useFaculty();
  const [restoring, setRestoring] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function restore(row: BankRow) {
    setRestoring(row.id);
    startTransition(async () => {
      const result = await restoreQuestionAction({ faculty, id: row.id });
      setRestoring(null);
      if (!result.success) return void toast.error(result.error);
      toast.success(
        result.data.leftCase
          ? "Question restaurée en brouillon, hors cas : son cas clinique a été supprimé."
          : `Question restaurée à la fin de « ${row.examLabel} ».`,
      );
    });
  }

  const restoreButton = (r: BankRow) => (
    <Button size="sm" variant="outline" loading={restoring === r.id} disabled={restoring !== null} onClick={() => restore(r)}>
      <RotateCcw /> Restaurer
    </Button>
  );

  const columns: Column<BankRow>[] = [
    { key: "statement", header: "Énoncé", className: "min-w-64 max-w-md", cell: (r) => <span className="line-clamp-2 text-sm whitespace-normal">{r.excerpt}</span> },
    { key: "type", header: "Type", cell: (r) => <QuestionTypeBadge type={r.type} inCase={r.inCase} /> },
    { key: "exam", header: "Examen", className: "text-xs text-muted-foreground whitespace-nowrap", cell: (r) => r.examLabel },
    { key: "status", header: "Avant", cell: (r) => <BankStatusBadge row={r} /> },
    { key: "by", header: "Supprimée par", className: "max-w-32 truncate text-xs text-muted-foreground", cell: (r) => r.deletedByName ?? "—" },
    {
      key: "when",
      header: "Le",
      className: "text-xs text-muted-foreground whitespace-nowrap",
      cell: (r) => (r.deletedAt ? <RelativeTime iso={r.deletedAt} now={now} /> : "—"),
    },
  ];

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">Les questions supprimées restent ici : les sessions des étudiants qui les contiennent continuent de fonctionner.</p>
      <DataTable
        label="Corbeille"
        columns={columns}
        rows={page.rows}
        getRowId={(r) => r.id}
        empty={{ title: "La corbeille est vide", description: "Les questions supprimées apparaîtront ici." }}
        mobileCard={(r) => ({
          title: r.excerpt,
          meta: [r.examLabel, `Supprimée par ${r.deletedByName ?? "—"}`],
        })}
        rowActions={restoreButton}
      />
      {page.total > 0 && <Pagination total={page.total} window={page.window} size={size} />}
    </div>
  );
}
