"use client";

import { Plane } from "lucide-react";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { deName, visitLabel } from "@/lib/faculty/labels";
import { visitChip } from "@/lib/faculty/visits";
import { formatShortDate } from "@/lib/format";

/**
 * "En visite · via Alger" next to the faculty name (cross-faculty part 2): every open level of
 * this faculty comes from a subscription elsewhere. From 640px (the phone top bar has no room;
 * the sidebar block says it there).
 */
export function VisitChip() {
  const { visits } = useShellData();
  const faculty = useFaculty();
  const level = visitChip(visits, faculty.id);
  if (!level?.fromFacultyName) return null;

  const tip = `Ton abonnement ${level.name} · ${level.fromFacultyName} t'ouvre ${level.slug === "residanat" ? "le" : "la"} ${level.name} ${deName(faculty.name)} jusqu'au ${formatShortDate(level.expiresAt)}.`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="hidden shrink-0 items-center gap-1 rounded-full border border-faculty/30 bg-faculty/10 px-2 py-0.5 text-xs font-medium text-faculty outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
        >
          <Plane className="size-3" aria-hidden="true" />
          En visite · {visitLabel(level.fromFacultyName)}
          <span className="sr-only">. {tip}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{tip}</TooltipContent>
    </Tooltip>
  );
}
