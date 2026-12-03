"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { deleteSourceAction, moveSourceAction } from "@/actions/admin/structure";
import { BlockedDelete } from "@/components/admin/kit/BlockedDelete";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { ReorderButtons, RowMenu } from "@/components/admin/kit/RowControls";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { SourceSheet } from "@/components/admin/structure/SourceSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { applyOrder, moveItem, type MoveDirection } from "@/lib/admin/reorder";
import { plural } from "@/lib/format";
import { SOURCE_KINDS, SOURCE_KIND_LABELS, type SourceKind } from "@/lib/sessions/filters";
import type { AdminSource, AdminSourcePage } from "@/types/admin-structure";

const KIND_TONES: Record<SourceKind, string> = {
  EXTERNAT: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  INTERNAT: "bg-violet-500/12 text-violet-700 dark:text-violet-400",
  RESIDANAT: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

const SORTS = [
  { value: "order", label: "Ordre d'affichage" },
  { value: "name", label: "Nom (A → Z)" },
  { value: "exams", label: "Plus d'examens" },
];

interface SourcesTableProps {
  data: AdminSourcePage;
  /** Reorder only on the unfiltered list in display order. */
  canReorder: boolean;
  size: number;
}

export function SourcesTable({ data, canReorder, size }: SourcesTableProps) {
  const [optimistic, setOptimistic] = useOptimistic(data.rows, applyOrder<AdminSource>);
  const [, startTransition] = useTransition();
  const [sheet, setSheet] = useState<{ source: AdminSource | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminSource | null>(null);
  const [blocked, setBlocked] = useState<{ name: string; examsCount: number; id: string } | null>(null);
  const [deletePending, startDelete] = useTransition();
  const totalAll = SOURCE_KINDS.reduce((sum, k) => sum + data.kindCounts[k], 0);
  const nextOrder = optimistic.reduce((max, s) => Math.max(max, s.sortOrder + 1), 0);

  function move(source: AdminSource, direction: MoveDirection) {
    startTransition(async () => {
      setOptimistic(moveItem(optimistic, source.id, direction));
      const result = await moveSourceAction({ id: source.id, direction });
      if (!result.success) toast.error(result.error);
    });
  }

  function remove(source: AdminSource) {
    startDelete(async () => {
      const result = await deleteSourceAction({ id: source.id });
      if (!result.success) return void toast.error(result.error);
      setDeleting(null);
      if (!result.data.ok) return setBlocked({ id: source.id, name: source.name, examsCount: result.data.examsCount });
      toast.success(`Source « ${source.name} » supprimée.`);
    });
  }

  function askDelete(source: AdminSource) {
    setBlocked(null);
    if (source.examsCount > 0) return setBlocked({ id: source.id, name: source.name, examsCount: source.examsCount });
    setDeleting(source);
  }

  const reorder = (source: AdminSource, index: number) => (
    <ReorderButtons
      name={source.name}
      isFirst={data.window.from + index === 1}
      isLast={data.window.from + index === totalAll}
      disabled={!canReorder}
      onMove={(direction) => move(source, direction)}
    />
  );

  const kindBadge = (kind: SourceKind) => (
    <Badge variant="secondary" className={KIND_TONES[kind]}>
      {SOURCE_KIND_LABELS[kind]}
    </Badge>
  );

  const columns: Column<AdminSource>[] = [
    { key: "order", header: "Ordre", className: "w-20", cell: (s) => reorder(s, optimistic.indexOf(s)) },
    { key: "name", header: "Source", cell: (s) => <span className="font-medium">{s.name}</span> },
    { key: "kind", header: "Type", cell: (s) => kindBadge(s.kind) },
    { key: "exams", header: "Examens", numeric: true, cell: (s) => s.examsCount },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <TableToolbar
            searchLabel="Rechercher une source"
            searchPlaceholder="Rechercher une source…"
            filters={[
              {
                key: "kind",
                label: "Type",
                options: SOURCE_KINDS.map((k) => ({ value: k, label: SOURCE_KIND_LABELS[k], count: data.kindCounts[k] })),
              },
            ]}
            sorts={SORTS}
            defaultSort="order"
          />
        </div>
        <Button className="h-9" onClick={() => setSheet({ source: null })}>
          <Plus /> Nouvelle source
        </Button>
      </div>

      {!canReorder && optimistic.length > 1 && (
        <p className="text-xs text-muted-foreground">Retire la recherche et les filtres, et trie par ordre d&apos;affichage pour réordonner.</p>
      )}

      {blocked && (
        <BlockedDelete
          title={`Impossible de supprimer « ${blocked.name} »`}
          reason={`Elle est utilisée par ${plural(blocked.examsCount, "examen")}. Déplace ou supprime ces examens d'abord.`}
          links={[{ href: `/admin/exams?source=${blocked.id}`, label: "Voir ses examens" }]}
        />
      )}

      <DataTable
        label="Sources"
        columns={columns}
        rows={optimistic}
        getRowId={(s) => s.id}
        empty={{
          title: totalAll === 0 ? "Aucune source" : "Aucune source ne correspond",
          description: totalAll === 0 ? "Crée la première source d'examens." : "Change la recherche ou les filtres.",
        }}
        mobileCard={(s) => ({
          leading: reorder(s, optimistic.indexOf(s)),
          title: s.name,
          meta: [
            <span key="meta" className="flex items-center gap-2">
              {kindBadge(s.kind)} {plural(s.examsCount, "examen")}
            </span>,
          ],
        })}
        rowActions={(s) => (
          <RowMenu name={s.name}>
            <DropdownMenuItem onSelect={() => setSheet({ source: s })}>
              <Pencil /> Modifier
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => askDelete(s)}>
              <Trash2 /> Supprimer
            </DropdownMenuItem>
          </RowMenu>
        )}
      />

      {data.total > 0 && <Pagination total={data.total} window={data.window} size={size} />}

      {sheet && (
        <SourceSheet key={sheet.source?.id ?? "new"} source={sheet.source} nextOrder={nextOrder} onClose={() => setSheet(null)} />
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Supprimer « ${deleting?.name ?? ""} » ?`}
        description="Aucun examen n'utilise cette source. Elle disparaîtra des filtres et de l'administration."
        confirmLabel="Supprimer"
        destructive
        pending={deletePending}
        onConfirm={() => deleting && remove(deleting)}
      />
    </div>
  );
}
