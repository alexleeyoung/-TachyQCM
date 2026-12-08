"use client";

import Link from "next/link";
import { Download, Eye, Printer } from "lucide-react";

import { UsageBar } from "@/components/admin/codes/UsageBar";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  BATCH_BADGE,
  BATCH_SORTS,
  BATCH_SORT_LABELS,
  BATCH_STATUSES,
  BATCH_STATUS_LABELS,
  BATCH_TABLE,
  NO_LABEL_NAME,
  batchExportHref,
  batchPath,
  batchPrintPath,
  lastDayText,
  type BatchQueryResult,
  type BatchRow,
} from "@/lib/admin/codes";
import type { CodeYearOption } from "@/types/admin-codes";

interface BatchTableProps {
  result: BatchQueryResult;
  size: number;
  years: CodeYearOption[];
  filtered: boolean;
  now: number;
}

/** One row per batch: level, count, used (bar), expired unused, deadline, status. */
export function BatchTable({ result, size, years, filtered, now }: BatchTableProps) {
  const { slug } = useFaculty();
  const name = (b: BatchRow) => b.label ?? NO_LABEL_NAME;

  const columns: Column<BatchRow>[] = [
    {
      key: "label",
      header: "Lot",
      cell: (b) => (
        <div className="grid min-w-0">
          <Link href={batchPath(slug, b.label)} className="truncate font-medium hover:underline">
            {name(b)}
          </Link>
          <span className="text-xs text-muted-foreground">
            {b.creator ? `${b.creator} · ` : ""}
            <RelativeTime iso={b.createdAt} now={now} />
          </span>
        </div>
      ),
    },
    { key: "levels", header: "Niveau", cell: (b) => b.levels },
    { key: "total", header: "Codes", numeric: true, cell: (b) => b.total },
    { key: "used", header: "Utilisés", cell: (b) => <UsageBar used={b.used} total={b.total} /> },
    { key: "expired", header: "Expirés", numeric: true, cell: (b) => b.expired },
    { key: "deadline", header: "Valable jusqu'au", cell: (b) => <span className="tabular-nums">{lastDayText(b.validUntil)}</span> },
    { key: "status", header: "Statut", cell: (b) => <StatusBadge status={BATCH_BADGE[b.status]} /> },
  ];

  return (
    <div className="grid gap-4">
      <TableToolbar
        searchLabel="Rechercher un lot"
        searchPlaceholder="Nom du lot…"
        filters={[
          {
            key: "year",
            label: "Niveau",
            options: years.map((y) => ({ value: y.id, label: y.short, count: result.counts.year[y.id] ?? 0 })),
          },
          {
            key: "status",
            label: "Statut",
            options: BATCH_STATUSES.map((s) => ({ value: s, label: BATCH_STATUS_LABELS[s], count: result.counts.status[s] })),
          },
        ]}
        sorts={BATCH_SORTS.map((s) => ({ value: s, label: BATCH_SORT_LABELS[s] }))}
        defaultSort={BATCH_TABLE.defaultSort}
      />

      <DataTable
        label="Lots de codes"
        columns={columns}
        rows={result.rows}
        getRowId={(b) => b.label ?? "-"}
        empty={
          filtered
            ? { title: "Aucun lot ne correspond", description: "Change la recherche ou les filtres." }
            : { title: "Aucun code pour l'instant", description: "Génère un premier lot pour un niveau de cette faculté." }
        }
        mobileCard={(b) => ({
          title: (
            <Link href={batchPath(slug, b.label)} className="flex items-center gap-2">
              <span className="truncate">{name(b)}</span> <StatusBadge status={BATCH_BADGE[b.status]} />
            </Link>
          ),
          meta: [`${b.levels} · ${b.used} / ${b.total} utilisés · ${b.expired} expirés`, `Valable jusqu'au ${lastDayText(b.validUntil)}`],
        })}
        rowActions={(b) => (
          <RowMenu name={name(b)}>
            <DropdownMenuItem asChild>
              <Link href={batchPath(slug, b.label)}>
                <Eye /> Voir les codes
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={batchExportHref(slug, b.label)} download>
                <Download /> Exporter (.csv)
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={batchPrintPath(slug, b.label)}>
                <Printer /> Imprimer les cartes
              </Link>
            </DropdownMenuItem>
          </RowMenu>
        )}
      />

      {result.total > 0 && <Pagination total={result.total} window={result.window} size={size} />}
    </div>
  );
}
