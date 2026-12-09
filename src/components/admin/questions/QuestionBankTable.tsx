"use client";

import Link from "next/link";
import { ExternalLink, FileStack } from "lucide-react";
import { useMemo, useState } from "react";

import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { BankStatusBadge, QuestionTypeBadge, WarningIcons } from "@/components/admin/questions/BankBadges";
import { BankToolbar } from "@/components/admin/questions/BankToolbar";
import { BulkBar } from "@/components/admin/questions/BulkBar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import type { SavedView, SavedViewKey } from "@/lib/admin/question-bank";
import type { BankOptions, BankPage, BankRow } from "@/types/admin-question-bank";

interface QuestionBankTableProps {
  page: BankPage;
  size: number;
  options: BankOptions;
  views: SavedView[];
  activeView: SavedViewKey | null;
  /** Live questions of the faculty (picks the empty-state text). */
  totalAll: number;
  now: number;
  canPublish: boolean;
  /** "Mes questions" (workspace): one author's questions, no author column, back to the list after saving. */
  mine?: boolean;
}

/** Tab "Toutes": search, filters, the table with checkboxes and the bulk action bar. */
export function QuestionBankTable({ page, size, options, views, activeView, totalAll, now, canPublish, mine = false }: QuestionBankTableProps) {
  const { path } = useWorkPaths();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Only ids of the page shown count (a new page or a refresh drops the others)
  const selected = useMemo(() => new Set(page.rows.filter((r) => picked.has(r.id)).map((r) => r.id)), [page.rows, picked]);
  const selectedRows = page.rows.filter((r) => selected.has(r.id));

  const href = (r: BankRow) => path(`/questions/${r.id}${mine ? "?from=mine" : ""}`);
  const statement = (r: BankRow) => (
    // The whole row opens the editor (the link's box covers it; checkboxes and menus sit above)
    <Link href={href(r)} className="line-clamp-2 text-sm whitespace-normal outline-none after:absolute after:inset-0 hover:text-primary focus-visible:underline">
      {r.excerpt}
    </Link>
  );

  const allColumns: Column<BankRow>[] = [
    { key: "statement", header: "Énoncé", className: "min-w-64 max-w-md", cell: statement },
    { key: "type", header: "Type", cell: (r) => <QuestionTypeBadge type={r.type} inCase={r.inCase} /> },
    {
      key: "course",
      header: "Cours › module",
      className: "max-w-48",
      cell: (r) => (
        <span className="grid text-xs">
          <span className="truncate font-medium">{r.courseName}</span>
          <span className="truncate text-muted-foreground">{r.moduleName}</span>
        </span>
      ),
    },
    { key: "exam", header: "Examen", className: "text-xs text-muted-foreground whitespace-nowrap", cell: (r) => r.examLabel },
    { key: "status", header: "Statut", cell: (r) => <BankStatusBadge row={r} /> },
    { key: "author", header: "Auteur", className: "max-w-32 truncate text-xs text-muted-foreground", cell: (r) => r.authorName ?? "—" },
    { key: "updated", header: "Modifiée", className: "text-xs text-muted-foreground whitespace-nowrap", cell: (r) => <RelativeTime iso={r.updatedAt} now={now} /> },
    { key: "warnings", header: <span className="sr-only">Alertes</span>, cell: (r) => <WarningIcons row={r} /> },
  ];
  const columns = mine ? allColumns.filter((c) => c.key !== "author") : allColumns;

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="grid gap-4 pb-20">
      <BankToolbar options={options} views={views} activeView={activeView} />
      <DataTable
        label="Questions"
        columns={columns}
        rows={page.rows}
        getRowId={(r) => r.id}
        rowClassName={() => "relative"}
        selection={{
          selected,
          onToggle: toggle,
          onToggleAll: (checked) => setPicked(checked ? new Set(page.rows.map((r) => r.id)) : new Set()),
          rowLabel: (r) => `Choisir la question « ${r.excerpt.slice(0, 60)} »`,
        }}
        empty={{
          title: totalAll === 0 ? (mine ? "Tu n'as encore saisi aucune question" : "Aucune question") : "Aucune question ne correspond",
          description: totalAll === 0 ? "Les questions se saisissent depuis la page d'un examen." : "Change la recherche ou les filtres.",
        }}
        mobileCard={(r) => ({
          title: statement(r),
          meta: [
            <span key="where" className="flex items-center gap-2">
              <QuestionTypeBadge type={r.type} inCase={r.inCase} /> {r.courseName} · {r.examLabel}
            </span>,
            <span key="status" className="flex items-center gap-2">
              <BankStatusBadge row={r} /> <WarningIcons row={r} />
            </span>,
          ],
        })}
        rowActions={(r) => (
          <span className="relative z-10">
            <RowMenu name={r.excerpt.slice(0, 60)}>
              <DropdownMenuItem asChild>
                <Link href={href(r)}>
                  <ExternalLink /> Modifier
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={path(`/exams/${r.examId}`)}>
                  <FileStack /> Voir l&apos;examen
                </Link>
              </DropdownMenuItem>
            </RowMenu>
          </span>
        )}
      />
      {page.total > 0 && <Pagination total={page.total} window={page.window} size={size} />}
      {selectedRows.length > 0 && (
        <BulkBar rows={selectedRows} courses={options.courses} canPublish={canPublish} canSendToReview={mine} onClear={() => setPicked(new Set())} />
      )}
    </div>
  );
}
