"use client";

import Link from "next/link";
import { Eye, EyeOff, LayoutDashboard, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { moveFacultyAction } from "@/actions/admin/faculties";
import { useFacultyDialogs } from "@/components/admin/faculties/use-faculty-dialogs";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { ReorderButtons, RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { applyOrder, moveItem, type MoveDirection } from "@/lib/admin/reorder";
import { facultyAdminPagePath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminFacultyRow } from "@/types/admin-faculties";

interface FacultiesTableProps {
  rows: AdminFacultyRow[];
  counts: { active: number; hidden: number };
  /** Search or filter on: ↑ / ↓ would move rows the admin can't see. */
  filtered: boolean;
  emblemUploads: boolean;
  /** `?new=1` (from the `/admin` cards): open the create sheet at once. */
  openCreate: boolean;
}

/** "Facultés" tab: every faculty, its levels and subscribers, with create / edit / hide / delete. */
export function FacultiesTable({ rows, counts, filtered, emblemUploads, openCreate }: FacultiesTableProps) {
  const [optimistic, setOptimistic] = useOptimistic(rows, applyOrder<AdminFacultyRow>);
  const [, startTransition] = useTransition();
  const dialogs = useFacultyDialogs({ emblemUploads, initialSheet: openCreate ? { mode: "create" } : null });

  useEffect(() => {
    if (!openCreate) return;
    // Drop `?new=1` so a refresh doesn't open the sheet again
    const params = new URLSearchParams(window.location.search);
    params.delete("new");
    window.history.replaceState(null, "", params.size ? `?${params}` : window.location.pathname);
  }, [openCreate]);

  function move(faculty: AdminFacultyRow, direction: MoveDirection) {
    startTransition(async () => {
      setOptimistic(moveItem(optimistic, faculty.id, direction));
      const result = await moveFacultyAction({ id: faculty.id, direction });
      if (!result.success) toast.error(result.error);
    });
  }

  const reorder = (f: AdminFacultyRow) => {
    const index = optimistic.indexOf(f);
    return (
      <ReorderButtons
        name={f.name}
        isFirst={index === 0}
        isLast={index === optimistic.length - 1}
        disabled={filtered}
        onMove={(d) => move(f, d)}
      />
    );
  };

  const status = (f: AdminFacultyRow) => <StatusBadge status={f.isActive ? "yearActive" : "yearHidden"} />;

  const columns: Column<AdminFacultyRow>[] = [
    { key: "order", header: "Ordre", className: "w-20", cell: reorder },
    {
      key: "name",
      header: "Faculté",
      cell: (f) => (
        <Link href={facultyAdminPagePath(f.id)} data-faculty-color={f.color} className="flex items-center gap-3 hover:underline">
          <FacultyEmblem faculty={f} size="sm" />
          <span className="grid">
            <span className="font-medium">{f.name}</span>
            <span className="text-xs text-muted-foreground">{f.fullName}</span>
          </span>
        </Link>
      ),
    },
    {
      key: "slug",
      header: "Slug · code",
      cell: (f) => (
        <code className="text-xs text-muted-foreground">
          /{f.slug} · {f.code}
        </code>
      ),
    },
    { key: "levels", header: "Années proposées", cell: (f) => f.levelsLabel || <span className="text-muted-foreground">Aucune</span> },
    { key: "subscribers", header: "Abonnés", numeric: true, cell: (f) => f.activeSubscribers },
    { key: "status", header: "Statut", cell: status },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <TableToolbar
            searchLabel="Rechercher une faculté"
            searchPlaceholder="Nom, slug ou code…"
            filters={[
              {
                key: "status",
                label: "Statut",
                options: [
                  { value: "active", label: "Active", count: counts.active },
                  { value: "hidden", label: "Masquée", count: counts.hidden },
                ],
              },
            ]}
          />
        </div>
        <Button onClick={dialogs.create} className="shrink-0">
          <Plus /> Nouvelle faculté
        </Button>
      </div>

      {dialogs.blockedAlert}

      <DataTable
        label="Facultés"
        columns={columns}
        rows={optimistic}
        getRowId={(f) => f.id}
        rowClassName={(f) => cn(!f.isActive && "opacity-75")}
        empty={{ title: filtered ? "Aucune faculté ne correspond" : "Aucune faculté", description: filtered ? "Change la recherche ou le filtre." : undefined }}
        mobileCard={(f) => ({
          leading: reorder(f),
          title: (
            <Link href={facultyAdminPagePath(f.id)} data-faculty-color={f.color} className="flex items-center gap-2">
              <FacultyEmblem faculty={f} size="sm" /> {f.name} {status(f)}
            </Link>
          ),
          meta: [`/${f.slug} · ${f.code} · ${f.levelsLabel || "aucune année"}`, plural(f.activeSubscribers, "abonné")],
        })}
        rowActions={(f) => (
          <RowMenu name={f.name}>
            <DropdownMenuItem onSelect={() => dialogs.edit(f)}>
              <Pencil /> Modifier
            </DropdownMenuItem>
            {f.isActive ? (
              <DropdownMenuItem onSelect={() => dialogs.hide(f)}>
                <EyeOff /> Masquer
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => dialogs.show(f)}>
                <Eye /> Afficher
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href={facultyAdminPagePath(f.id)}>
                <LayoutDashboard /> Page de la faculté
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => dialogs.askDelete(f)}>
              <Trash2 /> Supprimer
            </DropdownMenuItem>
          </RowMenu>
        )}
      />
      <p className="text-xs text-muted-foreground">
        Une faculté masquée reste « Bientôt » sur le sélecteur (sans page publique ni achat) et ses abonnés gardent leur accès. Seule une faculté vide (sans module,
        abonnement, code, paiement, reçu ni session) peut être supprimée.
      </p>
      {dialogs.dialogs}
    </div>
  );
}
