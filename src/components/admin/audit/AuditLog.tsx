"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarRange, ScrollText } from "lucide-react";
import { useState } from "react";

import { AuditEntryRow } from "@/components/admin/audit/AuditEntryRow";
import { AuditEntrySheet } from "@/components/admin/audit/AuditEntrySheet";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AUDIT_ACTIONS, AUDIT_ACTION_LABELS, AUDIT_DATE_KEYS, AUDIT_ENTITY_LABELS, AUDIT_ENTITY_TYPES, NO_FACULTY, dayLabel, groupByDay } from "@/lib/admin/audit";
import type { AuditFilterOptions, AuditPage } from "@/types/admin-audit";

interface AuditLogProps {
  page: AuditPage;
  options: AuditFilterOptions;
  filtered: boolean;
  /** A cursor is in the URL: this is an older page. */
  older: boolean;
  /** Server time of the render ("Aujourd'hui", "Hier"). */
  now: number;
}

/** Every change of every faculty, newest first, grouped by day; a row opens its diff. */
export function AuditLog({ page, options, filtered, older, now }: AuditLogProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const { hrefWith } = useTableParams();
  const groups = groupByDay(page.items);

  return (
    <div className="grid gap-4">
      <TableToolbar
        searchLabel="Identifiant de l'élément"
        searchPlaceholder="Identifiant (question, examen, utilisateur…)"
        stacked
        filters={[
          { key: "faculty", label: "Faculté", options: [...options.faculties.map((f) => ({ value: f.id, label: f.label })), { value: NO_FACULTY, label: "Toutes les facultés (global)" }] },
          { key: "actor", label: "Auteur", options: options.actors.map((a) => ({ value: a.id, label: a.label })) },
          { key: "action", label: "Action", options: AUDIT_ACTIONS.map((a) => ({ value: a, label: AUDIT_ACTION_LABELS[a] })) },
          { key: "type", label: "Élément", options: AUDIT_ENTITY_TYPES.map((t) => ({ value: t, label: AUDIT_ENTITY_LABELS[t] })) },
        ]}
        extraKeys={[...AUDIT_DATE_KEYS]}
      >
        <DateRange />
      </TableToolbar>

      {groups.length === 0 ? (
        <Empty className="rounded-xl border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScrollText aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{filtered ? "Aucune modification ne correspond" : "Aucune modification pour l'instant"}</EmptyTitle>
            {filtered && <EmptyDescription>Change les filtres ou l&apos;identifiant.</EmptyDescription>}
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-4">
          {groups.map((group) => (
            <section key={group.day} aria-labelledby={`audit-day-${group.day}`} className="overflow-hidden rounded-xl border bg-card">
              <h2 id={`audit-day-${group.day}`} className="sticky top-0 border-b bg-muted/60 px-3 py-1.5 text-xs font-semibold text-muted-foreground backdrop-blur">
                {dayLabel(group.day, new Date(now))}
              </h2>
              <ul className="divide-y">
                {group.rows.map((item) => (
                  <li key={item.id}>
                    <AuditEntryRow item={item} onOpen={setOpenId} timeOnly />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {(older || page.nextCursor) && (
        <nav aria-label="Pages du journal" className="flex flex-wrap items-center justify-between gap-2">
          {older ? (
            <Button asChild variant="outline" size="sm">
              <Link href={hrefWith({ cursor: null })} scroll={false}>
                <ArrowLeft aria-hidden="true" /> Revenir aux plus récentes
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {page.nextCursor && (
            <Button asChild variant="outline" size="sm">
              <Link href={hrefWith({ cursor: page.nextCursor })}>
                Plus anciennes <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          )}
        </nav>
      )}

      <AuditEntrySheet entryId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** Date range (Algiers days, both ends included). */
function DateRange() {
  const { searchParams, setParams } = useTableParams();
  const count = AUDIT_DATE_KEYS.filter((k) => searchParams.get(k)).length;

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
          <legend className="mb-1 text-sm font-medium">Période</legend>
          <div className="grid grid-cols-2 gap-2">
            {AUDIT_DATE_KEYS.map((key) => (
              <div key={key} className="grid gap-1">
                <Label htmlFor={`audit-${key}`} className="text-xs font-normal text-muted-foreground">
                  {key === "from" ? "Du" : "Au"}
                </Label>
                <Input
                  id={`audit-${key}`}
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
