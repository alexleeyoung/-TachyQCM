"use client";

import { Crown, Eye, EyeOff, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { deleteFacultyYearAction, setFacultyYearActiveAction } from "@/actions/admin/structure";
import { BlockedDelete } from "@/components/admin/kit/BlockedDelete";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { StudyYearSheet, type YearSheetTarget } from "@/components/admin/structure/StudyYearSheet";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { describeCounts } from "@/lib/admin/courses";
import { priceGapNote, priceGaps } from "@/lib/admin/faculties";
import { deName } from "@/lib/faculty/labels";
import { currentPrice, launchPriceLabel } from "@/lib/faculty/price";
import { formatPrice, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminFacultyYear, AdminFacultyYearRow, FacultyYearUsage, LevelPrice } from "@/types/admin-faculties";

type OpenRow = AdminFacultyYearRow & { year: AdminFacultyYear };

const isOpen = (row: AdminFacultyYearRow): row is OpenRow => row.year !== null;

function usageText(u: FacultyYearUsage): string {
  return describeCounts([
    [u.modules, "module"],
    [u.subscriptions, "abonnement"],
    [u.codes, "code"],
    [u.payments, "paiement"],
    [u.receipts, "reçu"],
    [u.sessions, "session"],
  ]);
}

/**
 * "Années" tab: every global level in order. Opened in this faculty: price, launch price,
 * subscribers, modules and status, with edit / hide / delete (empty only). Not opened: "Ouvrir".
 */
export function StudyYearsTable({ rows, now }: { rows: AdminFacultyYearRow[]; now: number }) {
  const { id: facultyId, slug: faculty, name: facultyName } = useFaculty();
  const [sheet, setSheet] = useState<YearSheetTarget | null>(null);
  const [hiding, setHiding] = useState<OpenRow | null>(null);
  const [deleting, setDeleting] = useState<OpenRow | null>(null);
  const [blocked, setBlocked] = useState<{ name: string; usage: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function setActive(row: OpenRow, isActive: boolean) {
    startTransition(async () => {
      const result = await setFacultyYearActiveAction({ faculty, id: row.year.id, isActive });
      if (!result.success) return void toast.error(result.error);
      toast.success(isActive ? `${row.level.name} est de nouveau proposée.` : `${row.level.name} est masquée.`);
      setHiding(null);
    });
  }

  function remove(row: OpenRow) {
    setBlocked(null);
    startTransition(async () => {
      const result = await deleteFacultyYearAction({ faculty, id: row.year.id });
      if (!result.success) return void toast.error(result.error);
      setDeleting(null);
      if (!result.data.ok) return setBlocked({ name: row.level.name, usage: usageText(result.data) });
      toast.success(`${row.level.name} n'est plus ouverte à ${facultyName}.`);
    });
  }

  function askDelete(row: OpenRow) {
    setBlocked(null);
    // Modules and subscribers are known here; the server re-checks everything
    const known = usageText({ modules: row.year.modulesCount, subscriptions: row.year.activeSubscribers, codes: 0, payments: 0, receipts: 0, sessions: 0 });
    if (known) return setBlocked({ name: row.level.name, usage: known });
    setDeleting(row);
  }

  /** "Lancement 2 000 DA · jusqu'au 24 décembre" while a launch price runs, else null. */
  const launchText = (year: AdminFacultyYear): string | null => {
    const p = currentPrice({ ...year, promoEndsAt: year.promoEndsAt ? new Date(year.promoEndsAt) : null }, new Date(now));
    return p.promoEndsAt ? `Lancement ${formatPrice(p.price)} · ${launchPriceLabel(p.promoEndsAt, new Date(now))}` : null;
  };

  const price = (row: AdminFacultyYearRow) => {
    if (!isOpen(row)) return <span className="text-muted-foreground">—</span>;
    const launch = launchText(row.year);
    return (
      <span className="inline-flex flex-col items-end gap-1">
        <span>{formatPrice(row.year.priceDzd)}</span>
        {launch && (
          <Badge variant="secondary" className="bg-warning-soft font-normal text-warning">
            {launch}
          </Badge>
        )}
      </span>
    );
  };

  const status = (row: AdminFacultyYearRow) =>
    isOpen(row) ? (
      <StatusBadge status={row.year.isActive ? "yearActive" : "yearHidden"} />
    ) : (
      <span className="text-xs text-muted-foreground">Non ouverte</span>
    );

  const nameCell = (row: AdminFacultyYearRow) => (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("font-medium", !isOpen(row) && "text-muted-foreground")}>{row.level.name}</span>
        {row.level.unlocksAllYears && <UnlocksAllTag />}
      </div>
      {row.level.unlocksAllYears && (
        <span className="text-xs text-muted-foreground">Débloque les 6 années {deName(facultyName)}</span>
      )}
    </div>
  );

  const columns: Column<AdminFacultyYearRow>[] = [
    { key: "name", header: "Année", cell: nameCell },
    { key: "price", header: "Prix / an", numeric: true, cell: price },
    { key: "subscribers", header: "Abonnés", numeric: true, cell: (r) => (isOpen(r) ? r.year.activeSubscribers : "—") },
    { key: "modules", header: "Modules", numeric: true, cell: (r) => (isOpen(r) ? r.year.modulesCount : "—") },
    { key: "status", header: "Statut", cell: status },
  ];

  const openButton = (row: AdminFacultyYearRow) => (
    <Button size="sm" variant="outline" onClick={() => setSheet({ mode: "open", level: row.level, otherPrices: row.otherPrices })}>
      <Plus /> Ouvrir
    </Button>
  );

  const priceNotes = priceGapNotes(rows, facultyId, now);

  return (
    <>
      {priceNotes.length > 0 && (
        <Alert className="border-warning/40 bg-warning-soft/60">
          <TriangleAlert className="text-warning" aria-hidden="true" />
          <AlertDescription className="grid gap-1">
            {priceNotes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </AlertDescription>
        </Alert>
      )}
      {blocked && (
        <BlockedDelete
          title={`Impossible de supprimer ${blocked.name}`}
          reason={`Elle est liée à ${blocked.usage}. Masque-la plutôt : les abonnés gardent leur accès.`}
        />
      )}
      <DataTable
        label={`Années ${deName(facultyName)}`}
        columns={columns}
        rows={rows}
        getRowId={(r) => r.level.id}
        rowClassName={(r) => cn(isOpen(r) && !r.year.isActive && "opacity-70")}
        mobileCard={(r) => ({
          title: (
            <span className="flex items-center gap-2">
              {r.level.name} {status(r)}
            </span>
          ),
          meta: isOpen(r)
            ? [
                `${formatPrice(r.year.priceDzd)} / an`,
                ...[launchText(r.year)].filter((text): text is string => text !== null),
                `${plural(r.year.activeSubscribers, "abonné")} · ${plural(r.year.modulesCount, "module")}`,
              ]
            : [],
        })}
        rowActions={(r) =>
          isOpen(r) ? (
            <RowMenu name={r.level.name}>
              <DropdownMenuItem onSelect={() => setSheet({ mode: "edit", level: r.level, year: r.year, otherPrices: r.otherPrices })}>
                <Pencil /> Modifier
              </DropdownMenuItem>
              {r.year.isActive ? (
                <DropdownMenuItem onSelect={() => setHiding(r)}>
                  <EyeOff /> Masquer l&apos;année
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => setActive(r, true)}>
                  <Eye /> Proposer à nouveau
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => askDelete(r)}>
                <Trash2 /> Supprimer
              </DropdownMenuItem>
            </RowMenu>
          ) : (
            openButton(r)
          )
        }
      />
      <p className="text-xs text-muted-foreground">
        Les niveaux (nom, ordre) sont communs à toutes les facultés : ils se modifient dans Facultés › Niveaux. Seule une année vide
        (sans module, abonnement, code, paiement, reçu ni session) peut être supprimée.
      </p>

      {sheet && <StudyYearSheet key={`${sheet.mode}-${sheet.level.id}`} target={sheet} onClose={() => setSheet(null)} />}

      <ConfirmDialog
        open={hiding !== null}
        onOpenChange={(open) => !open && setHiding(null)}
        title={`Masquer ${hiding?.level.name ?? ""} ?`}
        description={
          <>
            <p>Elle ne sera plus proposée à l&apos;achat à {facultyName}.</p>
            <p>{hiding && subscribersNote(hiding.year.activeSubscribers)}</p>
            {hiding && !hiding.level.unlocksAllYears && (
              <p>Les abonnés Résidanat de {facultyName} n&apos;y auront plus accès tant qu&apos;elle est masquée.</p>
            )}
          </>
        }
        confirmLabel="Masquer"
        pending={pending}
        onConfirm={() => hiding && setActive(hiding, false)}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Supprimer ${deleting?.level.name ?? ""} de ${facultyName} ?`}
        description="L'année est vide : elle ne sera plus ouverte dans cette faculté. Tu pourras la rouvrir plus tard."
        confirmLabel="Supprimer"
        destructive
        pending={pending}
        onConfirm={() => deleting && remove(deleting)}
      />
    </>
  );
}

/** V4: one warning per opened level whose current price differs in another visible faculty. */
function priceGapNotes(rows: AdminFacultyYearRow[], facultyId: string, now: number): string[] {
  const here: LevelPrice[] = rows.filter(isOpen).map((r) => ({
    facultyId,
    facultyName: "",
    studyYearId: r.level.id,
    price: currentPrice({ ...r.year, promoEndsAt: r.year.promoEndsAt ? new Date(r.year.promoEndsAt) : null }, new Date(now)).price,
  }));
  const gaps = priceGaps([...here, ...rows.flatMap((r) => r.otherPrices)]);
  return rows.flatMap((r) => {
    const note = gaps.has(r.level.id) ? priceGapNote(r.level.name, facultyId, gaps.get(r.level.id)!) : null;
    return note ? [note] : [];
  });
}

function subscribersNote(count: number): string {
  if (count === 0) return "Personne n'y est abonné en ce moment.";
  if (count === 1) return "Son abonné actuel garde son accès jusqu'à l'expiration.";
  return `Ses ${count} abonnés actuels gardent leur accès jusqu'à l'expiration.`;
}

export function UnlocksAllTag() {
  return (
    <Badge variant="secondary" className="gap-1 bg-warning-soft text-warning">
      <Crown className="size-3" aria-hidden="true" /> Débloque toutes les années
    </Badge>
  );
}
