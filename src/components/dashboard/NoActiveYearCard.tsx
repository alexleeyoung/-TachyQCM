"use client";

import Link from "next/link";
import { ArrowLeftRight, KeyRound, LockKeyhole, Tag } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PICKER_PATH } from "@/lib/faculty/paths";

/** Replaces the year-dependent sections when the user can't open any year of this faculty. */
export function NoActiveYearCard() {
  const faculty = useFaculty();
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
