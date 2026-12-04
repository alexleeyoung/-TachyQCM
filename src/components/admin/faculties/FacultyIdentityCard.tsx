"use client";

import Link from "next/link";
import { ExternalLink, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { useEffect } from "react";

import { usageText, useFacultyDialogs } from "@/components/admin/faculties/use-faculty-dialogs";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { FACULTY_COLOR_LABELS, isSlugLocked, type FacultyColor } from "@/lib/admin/faculties";
import { facultyPath } from "@/lib/faculty/paths";
import type { AdminFacultyRow } from "@/types/admin-faculties";

/** Identity of a faculty (emblem, color, code, slug, status) with Modifier and the ⋮ menu. */
export function FacultyIdentityCard({ faculty, emblemUploads, openEdit }: { faculty: AdminFacultyRow; emblemUploads: boolean; openEdit: boolean }) {
  const dialogs = useFacultyDialogs({ emblemUploads, afterDelete: "list", initialSheet: openEdit ? { mode: "edit", faculty } : null });

  useEffect(() => {
    if (!openEdit) return;
    // `?edit=1` (from the `/admin` cards): opened once, not again on refresh
    window.history.replaceState(null, "", window.location.pathname);
  }, [openEdit]);

  const used = usageText(faculty.usage);
  const rows: [string, React.ReactNode][] = [
    ["Nom complet", faculty.fullName],
    [
      "Adresse",
      <Link key="slug" href={facultyPath(faculty.slug)} className="inline-flex items-center gap-1 font-mono text-sm hover:underline" target="_blank">
        /{faculty.slug} <ExternalLink className="size-3.5" aria-hidden="true" />
      </Link>,
    ],
    ["Code", <span key="code" className="font-mono">{faculty.code}</span>],
    [
      "Couleur",
      <span key="color" className="inline-flex items-center gap-2">
        <span className="size-3 rounded-full bg-faculty" aria-hidden="true" />
        {FACULTY_COLOR_LABELS[faculty.color as FacultyColor] ?? faculty.color}
      </span>,
    ],
    ["Liée à", used || "Rien pour l'instant (vide)"],
  ];

  return (
    <>
      {dialogs.blockedAlert}
      <Card data-faculty-color={faculty.color} className="border-t-4 border-t-faculty">
        <CardContent className="grid gap-5">
          <div className="flex flex-wrap items-start gap-4">
            <FacultyEmblem faculty={faculty} size="lg" />
            {/* At least 12rem so the buttons wrap under it on phones instead of squeezing it */}
            <div className="min-w-48 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight">{faculty.name}</h2>
                <StatusBadge status={faculty.isActive ? "yearActive" : "yearHidden"} />
              </div>
              <p className="text-sm text-muted-foreground">
                {faculty.isActive
                  ? faculty.openYears > 0
                    ? "Visible sur le sélecteur, avec sa page publique."
                    : "Visible sur le sélecteur en « Bientôt » : aucune année proposée."
                  : "Masquée : « Bientôt » sur le sélecteur, sans page ni achat ; ses abonnés gardent leur accès."}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" onClick={() => dialogs.edit(faculty)}>
                <Pencil /> Modifier
              </Button>
              <RowMenu name={faculty.name}>
                {faculty.isActive ? (
                  <DropdownMenuItem onSelect={() => dialogs.hide(faculty)}>
                    <EyeOff /> Masquer
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => dialogs.show(faculty)}>
                    <Eye /> Afficher
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => dialogs.askDelete(faculty)}>
                  <Trash2 /> Supprimer
                </DropdownMenuItem>
              </RowMenu>
            </div>
          </div>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {isSlugLocked(faculty.usage) && (
            <p className="text-xs text-muted-foreground">
              Le slug est verrouillé (contenu, abonnés ou codes){faculty.usage.codes > 0 ? ", le code aussi (codes imprimés)" : ""}.
            </p>
          )}
        </CardContent>
      </Card>
      {dialogs.dialogs}
    </>
  );
}
