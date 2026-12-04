import { FacultyLink } from "@/components/faculty/FacultyLink";
import { KeyRound, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Replaces the year-dependent sections when the user can't open any study year. */
export function NoActiveYearCard() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 px-4 py-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <LockKeyhole className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-1 font-semibold">Aucune année active</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Active un code pour accéder aux examens de ton année. Les examens gratuits restent disponibles.
        </p>
        <Button asChild size="sm" className="mt-2 rounded-xl">
          <FacultyLink href="/subscription#code">
            <KeyRound /> Activer un code
          </FacultyLink>
        </Button>
      </CardContent>
    </Card>
  );
}
