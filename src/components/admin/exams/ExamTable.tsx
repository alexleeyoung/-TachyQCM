"use client";

import Link from "next/link";
import { ExternalLink, Gift, Pencil, Trash2 } from "lucide-react";

import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { SourceKindBadge } from "@/components/admin/kit/SourceKindBadge";
import { AssigneeChip } from "@/components/admin/team/AssigneeChip";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { examAdminLabel } from "@/lib/admin/exams";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { kindLabel } from "@/lib/sessions/filters";
import type { AdminExamRow } from "@/types/admin-exams";

interface ExamTableProps {
  rows: AdminExamRow[];
  /** Exams at all (not only the filtered ones): picks the empty-state text. */
  totalAll: number;
  now: number;
  /** Admin panel: ⋮ Modifier / Supprimer. Left out in the workspace (read-only list). */
  manage?: { onEdit: (exam: AdminExamRow) => void; onDelete: (exam: AdminExamRow) => void };
  /** Workspace: their own assignments read "Toi". */
  viewerId?: string;
}

function FreeTag() {
  return (
    <Badge variant="secondary" className="gap-1 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
      <Gift aria-hidden="true" /> Gratuit
    </Badge>
  );
}

function Count({ n, tone }: { n: number; tone?: string }) {
  return <span className={cn(n === 0 ? "text-muted-foreground/60" : tone)}>{n}</span>;
}

export function ExamTable({ rows, totalAll, now, manage, viewerId }: ExamTableProps) {
  const { path } = useWorkPaths();
  // Workspace: the viewer's own live questions in each exam
  const showMine = rows.some((r) => r.mine !== undefined);
  const title = (e: AdminExamRow) => (
    <Link href={path(`/exams/${e.id}`)} className="font-medium hover:text-primary hover:underline">
      {examAdminLabel(e)}
    </Link>
  );

  const columns: Column<AdminExamRow>[] = [
    {
      key: "exam",
      header: "Examen",
      cell: (e) => (
        <span className="flex items-center gap-2">
          {title(e)} {e.isFreeSample && <FreeTag />}
        </span>
      ),
    },
    { key: "year", header: "Année", cell: (e) => <span className="text-muted-foreground">{e.studyYearName}</span> },
    {
      key: "kind",
      header: "Type",
      cell: (e) => <SourceKindBadge kind={e.kind} />,
    },
    { key: "published", header: "Publiées", numeric: true, cell: (e) => <Count n={e.published} /> },
    ...(showMine
      ? [{ key: "mine", header: "Mes qst", numeric: true, cell: (e: AdminExamRow) => <Count n={e.mine ?? 0} tone="font-medium text-primary" /> }]
      : []),
    { key: "drafts", header: "Brouil.", numeric: true, cell: (e) => <Count n={e.drafts} tone="font-medium text-amber-700 dark:text-amber-400" /> },
    { key: "cases", header: "Cas", numeric: true, cell: (e) => <Count n={e.cases} /> },
    {
      key: "assignee",
      header: "Attribué à",
      cell: (e) => (e.assignee ? <AssigneeChip assignee={e.assignee} you={e.assignee.id === viewerId} /> : <span className="text-muted-foreground/60">–</span>),
    },
    { key: "created", header: "Créé", className: "text-xs text-muted-foreground", cell: (e) => <RelativeTime iso={e.createdAt} now={now} /> },
  ];

  return (
    <DataTable
      label="Examens"
      columns={columns}
      rows={rows}
      getRowId={(e) => e.id}
      empty={{
        title: totalAll === 0 ? "Aucun examen" : "Aucun examen ne correspond",
        description:
          totalAll > 0
            ? "Change la recherche ou les filtres."
            : manage
              ? "Crée le premier examen pour y saisir ses questions."
              : "Aucun examen dans cette faculté. Un admin doit d'abord créer les examens.",
      }}
      mobileCard={(e) => ({
        title: title(e),
        meta: [
          <span key="kind" className="flex items-center gap-2">
            {kindLabel(e.kind)} · {e.studyYearName} {e.isFreeSample && <FreeTag />}
          </span>,
          `${plural(e.published, "publiée")} · ${plural(e.drafts, "brouillon")} · ${e.cases} cas${e.mine !== undefined ? ` · ${e.mine} à moi` : ""}`,
          ...(e.assignee ? [<AssigneeChip key="assignee" assignee={e.assignee} you={e.assignee.id === viewerId} />] : []),
        ],
      })}
      rowActions={
        manage
          ? (e) => (
              <RowMenu name={examAdminLabel(e)}>
                <DropdownMenuItem asChild>
                  <Link href={path(`/exams/${e.id}`)}>
                    <ExternalLink /> Ouvrir
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => manage.onEdit(e)}>
                  <Pencil /> Modifier
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => manage.onDelete(e)}>
                  <Trash2 /> Supprimer
                </DropdownMenuItem>
              </RowMenu>
            )
          : undefined
      }
    />
  );
}
