"use client";

import { CalendarRange } from "lucide-react";
import { useState } from "react";

import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { ProofDetailSheet } from "@/components/admin/payments/ProofDetailSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  HISTORY_DATE_KEYS,
  HISTORY_SORTS,
  HISTORY_SORT_LABELS,
  HISTORY_STATUSES,
  HISTORY_STATUS_LABELS,
  HISTORY_TABLE,
  PAYMENT_METHOD_LABELS,
} from "@/lib/admin/payments";
import { formatPrice } from "@/lib/format";
import type { ProofHistoryResult, ProofHistoryRow } from "@/types/admin-payments";

interface ProofHistoryTableProps {
  result: ProofHistoryResult;
  size: number;
  filtered: boolean;
  /** The faculty chips already filter: the column stays, for "Toutes". */
  facultySelected: boolean;
  now: number;
}

const STATUS_BADGE = { APPROVED: "proofApproved", REJECTED: "proofRejected" } as const;

/** Reviewed receipts: search by student, filters, and a detail sheet per row. */
export function ProofHistoryTable({ result, size, filtered, facultySelected, now }: ProofHistoryTableProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const studentOf = (r: ProofHistoryRow) => r.studentName ?? r.studentEmail ?? "Compte supprimé";

  const columns: Column<ProofHistoryRow>[] = [
    {
      key: "date",
      header: "Envoyé",
      cell: (r) => <RelativeTime iso={r.createdAt} now={now} />,
    },
    {
      key: "student",
      header: "Étudiant",
      cell: (r) => (
        <div className="grid max-w-64 min-w-0">
          {/* Plain text until the users page (part 11); the whole row opens the detail */}
          <button
            type="button"
            onClick={() => setOpenId(r.id)}
            className="truncate text-left font-medium outline-none after:absolute after:inset-0 hover:text-primary focus-visible:underline"
          >
            {studentOf(r)}
          </button>
          {r.studentName && <span className="truncate text-xs text-muted-foreground">{r.studentEmail}</span>}
        </div>
      ),
    },
    ...(facultySelected
      ? []
      : [
          {
            key: "faculty",
            header: "Faculté",
            cell: (r: ProofHistoryRow) => (
              <span data-faculty-color={r.facultyColor} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-faculty" aria-hidden="true" />
                {r.facultyName}
                {r.facultyHidden && <Badge variant="secondary">Masquée</Badge>}
              </span>
            ),
          },
        ]),
    { key: "level", header: "Niveau", cell: (r) => r.level },
    { key: "amount", header: "Montant", numeric: true, cell: (r) => formatPrice(r.amountDzd) },
    { key: "method", header: "Moyen", cell: (r) => PAYMENT_METHOD_LABELS[r.method] },
    { key: "status", header: "Statut", cell: (r) => <StatusBadge status={STATUS_BADGE[r.status]} /> },
    { key: "reviewer", header: "Vérifié par", cell: (r) => <span className="text-muted-foreground">{r.reviewerName ?? "—"}</span> },
    { key: "reviewedAt", header: "Le", cell: (r) => <RelativeTime iso={r.reviewedAt} now={now} /> },
  ];

  return (
    <div className="grid gap-4">
      <TableToolbar
        searchLabel="Rechercher un étudiant"
        searchPlaceholder="Nom ou e-mail de l'étudiant…"
        filters={[
          { key: "level", label: "Niveau", options: result.levels.map((l) => ({ value: l.id, label: l.label })) },
          { key: "status", label: "Statut", options: HISTORY_STATUSES.map((s) => ({ value: s, label: HISTORY_STATUS_LABELS[s] })) },
          { key: "reviewer", label: "Vérifié par", options: result.reviewers.map((r) => ({ value: r.id, label: r.label })) },
        ]}
        sorts={HISTORY_SORTS.map((s) => ({ value: s, label: HISTORY_SORT_LABELS[s] }))}
        defaultSort={HISTORY_TABLE.defaultSort}
        extraKeys={[...HISTORY_DATE_KEYS]}
      >
        <ReviewDates />
      </TableToolbar>

      <DataTable
        label="Historique des reçus"
        columns={columns}
        rows={result.rows}
        getRowId={(r) => r.id}
        rowClassName={() => "relative cursor-pointer"}
        empty={
          filtered
            ? { title: "Aucun reçu ne correspond", description: "Change la recherche ou les filtres." }
            : { title: "Aucun reçu vérifié pour l'instant", description: "Les reçus approuvés ou refusés apparaîtront ici." }
        }
        mobileCard={(r) => ({
          title: (
            <button type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-2 text-left after:absolute after:inset-0">
              <span className="truncate">{studentOf(r)}</span> <StatusBadge status={STATUS_BADGE[r.status]} />
            </button>
          ),
          meta: [
            `${r.level} · ${r.facultyName}${r.facultyHidden ? " (masquée)" : ""} · ${formatPrice(r.amountDzd)}`,
            <>
              Vérifié <RelativeTime iso={r.reviewedAt} now={now} />
              {r.reviewerName ? ` par ${r.reviewerName}` : ""}
            </>,
          ],
        })}
      />

      {result.total > 0 && <Pagination total={result.total} window={result.window} size={size} />}

      <ProofDetailSheet proofId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** Review date range (Algiers days, both ends included). */
function ReviewDates() {
  const { searchParams, setParams } = useTableParams();
  const count = HISTORY_DATE_KEYS.filter((k) => searchParams.get(k)).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 rounded-lg bg-card">
          <CalendarRange aria-hidden="true" /> Dates
          {count > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-5 min-w-5 px-1 tabular-nums">
              {count}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-72 gap-3">
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Vérifié</legend>
          <div className="grid grid-cols-2 gap-2">
            {HISTORY_DATE_KEYS.map((key) => (
              <div key={key} className="grid gap-1">
                <Label htmlFor={`proof-${key}`} className="text-xs font-normal text-muted-foreground">
                  {key === "from" ? "Du" : "Au"}
                </Label>
                <Input
                  id={`proof-${key}`}
                  type="date"
                  className="h-8 px-2 text-sm"
                  value={searchParams.get(key) ?? ""}
                  onChange={(e) => setParams({ [key]: e.target.value || null })}
                />
              </div>
            ))}
          </div>
        </fieldset>
        {count > 0 && (
          <Button variant="link" size="sm" className="h-auto justify-self-start px-0" onClick={() => setParams({ from: null, to: null })}>
            Effacer les dates
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
