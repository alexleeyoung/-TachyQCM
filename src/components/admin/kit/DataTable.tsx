import { Inbox } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Numbers: right-aligned, tabular figures. */
  numeric?: boolean;
  className?: string;
}

export interface MobileCard {
  title: React.ReactNode;
  /** Up to two short lines under the title. */
  meta?: React.ReactNode[];
  /** Left of the title (e.g. reorder buttons). */
  leading?: React.ReactNode;
}

interface DataTableProps<T> {
  /** Accessible name of the table: "Années d'étude". */
  label: string;
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Below 768px each row becomes this card. */
  mobileCard: (row: T) => MobileCard;
  /** The row's ⋮ menu (or any trailing actions). */
  rowActions?: (row: T) => React.ReactNode;
  empty?: { title: string; description?: string; action?: React.ReactNode };
  /** Extra classes on a row (e.g. dimmed when hidden). */
  rowClassName?: (row: T) => string | undefined;
  /** Checkbox column (bulk actions): client components only. */
  selection?: TableSelection<T>;
}

export interface TableSelection<T> {
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  /** Header checkbox: every row of the page, or none. */
  onToggleAll: (checked: boolean) => void;
  /** Accessible name of a row's checkbox: "Choisir la question …". */
  rowLabel: (row: T) => string;
}

function SelectAll<T>({ selection, rows, getRowId }: { selection: TableSelection<T>; rows: T[]; getRowId: (row: T) => string }) {
  const count = rows.filter((r) => selection.selected.has(getRowId(r))).length;
  const state = count === 0 ? false : count === rows.length ? true : "indeterminate";
  return <Checkbox checked={state} onCheckedChange={(v) => selection.onToggleAll(v === true)} aria-label="Tout choisir sur cette page" />;
}

function RowCheckbox<T>({ selection, row, id }: { selection: TableSelection<T>; row: T; id: string }) {
  return (
    <Checkbox
      checked={selection.selected.has(id)}
      onCheckedChange={() => selection.onToggle(id)}
      aria-label={selection.rowLabel(row)}
      // Above a row-wide link (`after:inset-0`), so the click selects instead of opening
      className="relative z-10"
    />
  );
}

/**
 * Admin table: sticky header, 44px rows, numbers in tabular figures, row hover,
 * a ⋮ menu per row; a card list below 768px; an Empty state when there's no row.
 * Pure markup: works in server and client components (without `selection` in server ones).
 */
export function DataTable<T>({ label, columns, rows, getRowId, mobileCard, rowActions, empty, rowClassName, selection }: DataTableProps<T>) {
  if (rows.length === 0) {
    return (
      <Card className="py-0">
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{empty?.title ?? "Aucun élément"}</EmptyTitle>
            {empty?.description && <EmptyDescription>{empty.description}</EmptyDescription>}
          </EmptyHeader>
          {empty?.action}
        </Empty>
      </Card>
    );
  }

  return (
    <>
      <Card className="hidden gap-0 overflow-hidden py-0 md:block">
        <Table aria-label={label}>
          <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur">
            <TableRow className="hover:bg-transparent">
              {selection && (
                <TableHead className="h-10 w-10">
                  <SelectAll selection={selection} rows={rows} getRowId={getRowId} />
                </TableHead>
              )}
              {columns.map((col) => (
                <TableHead key={col.key} className={cn("h-10 text-xs", col.numeric && "text-right", col.className)}>
                  {col.header}
                </TableHead>
              ))}
              {rowActions && (
                <TableHead className="h-10 w-12">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={getRowId(row)}
                className={cn("h-11", rowClassName?.(row))}
                data-state={selection?.selected.has(getRowId(row)) ? "selected" : undefined}
              >
                {selection && (
                  <TableCell className="w-10">
                    <RowCheckbox selection={selection} row={row} id={getRowId(row)} />
                  </TableCell>
                )}
                {columns.map((col) => (
                  <TableCell key={col.key} className={cn(col.numeric && "text-right tabular-nums", col.className)}>
                    {col.cell(row)}
                  </TableCell>
                ))}
                {rowActions && <TableCell className="w-12 text-right">{rowActions(row)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <ul className="grid grid-cols-1 gap-2 md:hidden" aria-label={label}>
        {rows.map((row) => {
          const card = mobileCard(row);
          return (
            <li key={getRowId(row)}>
              <Card className={cn("flex-row items-center gap-3 px-4 py-3", rowClassName?.(row))}>
                {selection && <RowCheckbox selection={selection} row={row} id={getRowId(row)} />}
                {card.leading}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{card.title}</div>
                  {card.meta?.map((line, i) => (
                    <div key={i} className="truncate text-xs text-muted-foreground">
                      {line}
                    </div>
                  ))}
                </div>
                {rowActions?.(row)}
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Loading state with the table's shape (rows on desktop, cards on phones). */
export function DataTableSkeleton({ rows = 6, label }: { rows?: number; label: string }) {
  return (
    <div aria-busy="true">
      <span className="sr-only">Chargement de {label}…</span>
      <Card className="hidden gap-0 overflow-hidden py-0 md:block" aria-hidden="true">
        <div className="h-10 border-b bg-muted/60" />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-11 items-center gap-4 border-b px-3 last:border-0">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/6" />
            <Skeleton className="ml-auto h-4 w-16" />
          </div>
        ))}
      </Card>
      <div className="grid gap-2 md:hidden" aria-hidden="true">
        {Array.from({ length: Math.min(rows, 4) }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
