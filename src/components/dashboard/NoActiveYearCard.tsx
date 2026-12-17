"use client";

import Link from "next/link";
import { ArrowLeftRight, ArrowRight, KeyRound, LockKeyhole, Sparkles, Tag } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useTrialPopup } from "@/components/trial/TrialPopupProvider";
import { activateTrialHref } from "@/lib/subscriptions/trial-popup";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { PICKER_PATH, facultyPath } from "@/lib/faculty/paths";
import { openElsewhere } from "@/lib/faculty/visits";

/** Replaces the year-dependent sections when the user can't open any year of this faculty. */
export function NoActiveYearCard() {
  const faculty = useFaculty();
  const { visits, trial } = useShellData();
  const { open } = useTrialPopup();
  // Cross-faculty part 2: "Ta 3ème année est ouverte à : Alger, Oran"
  const elsewhere = openElsewhere(visits, faculty.id);
  // Free trial part 2: start it here, or activate after it ended
  const canTry = trial?.kind === "welcome" && trial.offers.length > 0 ? trial : null;
  const ended = trial?.kind === "ended" ? trial : null;
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 px-4 py-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <LockKeyhole className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-1 font-semibold">Aucune année active à {faculty.name}</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Choisis une offre ou active un code pour accéder aux examens de ton année à {faculty.name}.
        </p>
        {elsewhere.map((level) => (
          <p key={level.levelName} className="max-w-sm text-sm">
            {level.faculties[0]?.levelSlug === "residanat" ? `Ton ${level.levelName} est ouvert` : `Ta ${level.levelName} est ouverte`} à :{" "}
            {level.faculties.map((f, i) => (
              <span key={f.slug}>
                {i > 0 && ", "}
                <Link href={`${facultyPath(f.slug, "/dashboard")}?year=${f.levelSlug}`} className="font-medium text-primary underline-offset-4 hover:underline">
                  {f.name}
                </Link>
              </span>
            ))}
          </p>
        ))}
        {ended && <p className="max-w-sm text-sm font-medium">Ton essai de {ended.levelLabel} est terminé.</p>}
        {canTry && (
          <Button size="lg" className="mt-2 rounded-xl" onClick={() => open("level")}>
            <Sparkles /> Essayer gratuitement {canTry.days} jour{canTry.days > 1 ? "s" : ""}
          </Button>
        )}
        {ended && (
          <Button asChild size="lg" className="mt-2 rounded-xl">
            <Link href={activateTrialHref(ended)}>
              Activer mon abonnement <ArrowRight />
            </Link>
          </Button>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button asChild size="sm" className="rounded-xl">
            <FacultyLink href="/subscription#years">
              <Tag /> Voir les offres
            </FacultyLink>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-xl">
            <FacultyLink href="/subscription#code">
              <KeyRound /> Activer un code
            </FacultyLink>
          </Button>
          <Button asChild size="sm" variant="ghost" className="rounded-xl">
            <Link href={PICKER_PATH}>
              <ArrowLeftRight /> Changer de faculté
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
