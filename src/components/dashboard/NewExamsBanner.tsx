"use client";

import { Sparkles, X } from "lucide-react";
import { useState } from "react";

import { dismissNewExamsAction } from "@/actions/faculties";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import type { NewExamsBanner as Banner } from "@/lib/faculty/new-exams";

/**
 * "3 nouveaux examens à Alger depuis ta dernière visite" (I3). Closing or "Voir" marks them seen.
 * The page moves the visit date forward as it loads, so a re-render of the same page (a server
 * action setting a cookie, `refresh()`) sends `banner = null`: the first banner is kept until it
 * is closed or the page is reloaded.
 */
export function NewExamsBanner({ banner: fromServer }: { banner: Banner | null }) {
  const faculty = useFaculty();
  const [banner, setBanner] = useState(fromServer);
  const [open, setOpen] = useState(true);
  if (fromServer && !banner) setBanner(fromServer);
  if (!open || !banner) return null;

  function seen() {
    setOpen(false);
    void dismissNewExamsAction(faculty.slug);
  }

  const title =
    banner.count === 1
      ? `1 nouvel examen à ${faculty.name} depuis ta dernière visite`
      : `${banner.count} nouveaux examens à ${faculty.name} depuis ta dernière visite`;
  const more = banner.count > banner.labels.length ? ", …" : "";

  return (
    <section
      aria-label="Nouveaux examens"
      className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/8 p-4 motion-safe:animate-rise-in sm:items-center"
    >
      <Sparkles className="mt-0.5 size-5 shrink-0 text-primary sm:mt-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{title}</p>
        <p className="truncate text-muted-foreground">
          {banner.labels.join(", ")}
          {more}
        </p>
      </div>
      <Button asChild size="sm" className="shrink-0 rounded-xl">
        <FacultyLink href={`/sessions/new/exam?year=${banner.yearSlug}&new=1`} onClick={seen}>
          Voir
        </FacultyLink>
      </Button>
      <Button variant="ghost" size="icon-sm" className="shrink-0" onClick={seen} aria-label="Fermer">
        <X aria-hidden="true" />
      </Button>
    </section>
  );
}
