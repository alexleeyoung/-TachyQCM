"use client";

import { Crown, Eye, EyeOff, Pencil } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { moveStudyYearAction, setStudyYearActiveAction } from "@/actions/admin/structure";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { ReorderButtons, RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { StudyYearSheet } from "@/components/admin/structure/StudyYearSheet";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { applyOrder, moveItem, type MoveDirection } from "@/lib/admin/reorder";
import { formatPrice, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminStudyYear } from "@/types/admin-structure";

export function StudyYearsTable({ years }: { years: AdminStudyYear[] }) {
  const [optimistic, setOptimistic] = useOptimistic(years, applyOrder<AdminStudyYear>);
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState<AdminStudyYear | null>(null);
  const [hiding, setHiding] = useState<AdminStudyYear | null>(null);
  const [hidePending, startHide] = useTransition();

  function move(year: AdminStudyYear, direction: MoveDirection) {
    startTransition(async () => {
      setOptimistic(moveItem(optimistic, year.id, direction));
      const result = await moveStudyYearAction({ id: year.id, direction });
      if (!result.success) toast.error(result.error);
    });
  }

  function setActive(year: AdminStudyYear, isActive: boolean) {
    startHide(async () => {
      const result = await setStudyYearActiveAction({ id: year.id, isActive });
      if (!result.success) return void toast.error(result.error);
      toast.success(isActive ? `${year.name} est de nouveau proposée.` : `${year.name} est masquée.`);
      setHiding(null);
    });
  }

  const reorder = (year: AdminStudyYear, index: number) => (
    <ReorderButtons
      name={year.name}
      isFirst={index === 0}
      isLast={index === optimistic.length - 1}
      onMove={(direction) => move(year, direction)}
    />
  );

  const columns: Column<AdminStudyYear>[] = [
    { key: "order", header: "Ordre", className: "w-20", cell: (y) => reorder(y, optimistic.indexOf(y)) },
    {
      key: "name",
      header: "Année",
      cell: (y) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{y.name}</span>
          {y.unlocksAllYears && <UnlocksAllTag />}
        </div>
      ),
    },
    { key: "slug", header: "Slug", cell: (y) => <code className="text-xs text-muted-foreground">{y.slug}</code> },
    { key: "price", header: "Prix / an", numeric: true, cell: (y) => formatPrice(y.priceDzd) },
    { key: "subscribers", header: "Abonnés", numeric: true, cell: (y) => y.activeSubscribers },
    { key: "modules", header: "Modules", numeric: true, cell: (y) => y.modulesCount },
    { key: "status", header: "Statut", cell: (y) => <StatusBadge status={y.isActive ? "yearActive" : "yearHidden"} /> },
  ];

  return (
    <>
      <DataTable
        label="Années d'étude"
        columns={columns}
        rows={optimistic}
        getRowId={(y) => y.id}
        rowClassName={(y) => cn(!y.isActive && "opacity-70")}
        mobileCard={(y) => ({
          leading: reorder(y, optimistic.indexOf(y)),
          title: (
            <span className="flex items-center gap-2">
              {y.name} <StatusBadge status={y.isActive ? "yearActive" : "yearHidden"} />
            </span>
          ),
          meta: [
            `${formatPrice(y.priceDzd)} / an · ${y.slug}`,
            `${plural(y.activeSubscribers, "abonné")} · ${plural(y.modulesCount, "module")}${y.unlocksAllYears ? " · débloque tout" : ""}`,
          ],
        })}
        rowActions={(y) => (
          <RowMenu name={y.name}>
            <DropdownMenuItem onSelect={() => setEditing(y)}>
              <Pencil /> Modifier
            </DropdownMenuItem>
            {y.isActive ? (
              <DropdownMenuItem onSelect={() => setHiding(y)}>
                <EyeOff /> Masquer l&apos;année
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => setActive(y, true)}>
                <Eye /> Proposer à nouveau
              </DropdownMenuItem>
            )}
          </RowMenu>
        )}
      />
      <p className="text-xs text-muted-foreground">
        Les 7 années sont fixes : en ajouter ou en supprimer une passe par une migration. Le slug et « débloque toutes les années » ne
        se modifient pas ici, l&apos;application en dépend.
      </p>

      {editing && <StudyYearSheet key={editing.id} year={editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={hiding !== null}
        onOpenChange={(open) => !open && setHiding(null)}
        title={`Masquer ${hiding?.name ?? ""} ?`}
        description={
          <>
            <p>Elle ne sera plus proposée à l&apos;achat sur la page Abonnement.</p>
            <p>{hiding && subscribersNote(hiding.activeSubscribers)}</p>
            {hiding && !hiding.unlocksAllYears && (
              <p>Les abonnés Résidanat n&apos;y auront plus accès tant qu&apos;elle est masquée.</p>
            )}
          </>
        }
        confirmLabel="Masquer"
        pending={hidePending}
        onConfirm={() => hiding && setActive(hiding, false)}
      />
    </>
  );
}

function subscribersNote(count: number): string {
  if (count === 0) return "Personne n'y est abonné en ce moment.";
  if (count === 1) return "Son abonné actuel garde son accès jusqu'à l'expiration.";
  return `Ses ${count} abonnés actuels gardent leur accès jusqu'à l'expiration.`;
}

function UnlocksAllTag() {
  return (
    <Badge variant="secondary" className="gap-1 bg-amber-500/15 text-amber-700 dark:text-amber-400">
      <Crown className="size-3" aria-hidden="true" /> Débloque toutes les années
    </Badge>
  );
}
