"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";

import { CopyButton } from "@/components/admin/kit/CopyButton";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CODE_BADGE, CODE_STATUS_LABELS, type CodeStatus } from "@/lib/admin/codes";
import { normalizeSearch } from "@/lib/sessions/exam-filters";
import type { BatchCode } from "@/types/admin-codes";

const STEP = 100;
const STATUS_ORDER: CodeStatus[] = ["available", "used", "expired", "revoked"];

interface BatchCodesTableProps {
  codes: BatchCode[];
  counts: Record<CodeStatus, number>;
  /** Show the level column (old unlabelled codes can span several levels). */
  showYear: boolean;
  now: number;
}

function usedByText(c: BatchCode): string {
  if (!c.usedAt) return "";
  if (!c.usedBy) return "Compte supprimé";
  return c.usedBy.name ? `${c.usedBy.name} · ${c.usedBy.email}` : c.usedBy.email;
}

/** The batch's codes: status chips, search by code or email, 100 rows at a time. */
export function BatchCodesTable({ codes, counts, showYear, now }: BatchCodesTableProps) {
  const [status, setStatus] = useState<CodeStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(STEP);

  const visible = useMemo(() => {
    const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
    return codes.filter((c) => {
      if (status !== "all" && c.status !== status) return false;
      const text = normalizeSearch(`${c.code} ${c.code.replace(/-/g, "")} ${usedByText(c)}`);
      return words.every((w) => text.includes(w));
    });
  }, [codes, status, query]);

  const columns: Column<BatchCode>[] = [
    {
      key: "code",
      header: "Code",
      cell: (c) => (
        <span className="flex items-center gap-1">
          <span className="font-mono font-medium tracking-wide">{c.code}</span>
          <CopyButton value={c.code} label={`le code ${c.code}`} />
        </span>
      ),
    },
    { key: "status", header: "Statut", cell: (c) => <StatusBadge status={CODE_BADGE[c.status]} /> },
    ...(showYear ? [{ key: "year", header: "Niveau", cell: (c: BatchCode) => c.yearLabel }] : []),
    {
      key: "usedBy",
      header: "Activé par",
      className: "max-w-72",
      cell: (c) => (c.usedAt ? <span className="block truncate">{usedByText(c)}</span> : <span className="text-muted-foreground">–</span>),
    },
    {
      key: "usedAt",
      header: "Activé",
      cell: (c) => (c.usedAt ? <RelativeTime iso={c.usedAt} now={now} /> : <span className="text-muted-foreground">–</span>),
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(STEP);
            }}
            placeholder="Code ou email…"
            aria-label="Rechercher dans le lot"
            className="h-9 rounded-lg bg-card pl-9"
          />
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          value={status}
          onValueChange={(v) => {
            setStatus((v || "all") as CodeStatus | "all");
            setShown(STEP);
          }}
          className="flex-wrap"
          aria-label="Statut"
        >
          <ToggleGroupItem value="all" className="h-9 px-3">
            Tous <span className="text-muted-foreground tabular-nums">{codes.length}</span>
          </ToggleGroupItem>
          {STATUS_ORDER.filter((s) => counts[s] > 0).map((s) => (
            <ToggleGroupItem key={s} value={s} className="h-9 px-3">
              {CODE_STATUS_LABELS[s]} <span className="text-muted-foreground tabular-nums">{counts[s]}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <DataTable
        label="Codes du lot"
        columns={columns}
        rows={visible.slice(0, shown)}
        getRowId={(c) => c.id}
        empty={{ title: "Aucun code ne correspond", description: "Change la recherche ou le statut." }}
        mobileCard={(c) => ({
          title: (
            <span className="flex items-center gap-2">
              <span className="font-mono">{c.code}</span> <StatusBadge status={CODE_BADGE[c.status]} />
            </span>
          ),
          meta: c.usedAt ? [usedByText(c)] : showYear ? [c.yearLabel] : undefined,
        })}
        rowActions={(c) => <span className="md:hidden">{<CopyButton value={c.code} label={`le code ${c.code}`} />}</span>}
      />

      {visible.length > shown && (
        <Button variant="outline" className="justify-self-center" onClick={() => setShown((n) => n + STEP)}>
          Afficher {Math.min(STEP, visible.length - shown)} codes de plus ({visible.length - shown} restants)
        </Button>
      )}
    </div>
  );
}
