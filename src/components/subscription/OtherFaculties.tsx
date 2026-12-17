"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useFacultyTravel } from "@/components/faculty/travel/FacultyTravelProvider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { facultyPath } from "@/lib/faculty/paths";
import { isPlainClick, startsTravel } from "@/lib/faculty/travel";
import { formatDate } from "@/lib/format";
import type { OtherFaculty } from "@/types/subscription";

/**
 * "Tes autres facultés" (S3): active years in other faculties, each with a link to its space.
 * A plain click plays the faculty travel splash, like the "Autres facultés" menu.
 */
export function OtherFaculties({ faculties }: { faculties: OtherFaculty[] }) {
  const current = useFaculty();
  const { start } = useFacultyTravel();
  if (faculties.length === 0) return null;
  return (
    <Card className="motion-safe:animate-rise-in">
      <CardHeader>
        <CardTitle>Tes autres facultés</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {faculties.map((f) => (
            <li key={f.slug}>
              <Link
                href={facultyPath(f.slug, "/subscription")}
                data-faculty-color={f.color}
                onClick={(e) => {
                  if (!isPlainClick(e) || !startsTravel(current.id, f.id)) return;
                  start({ from: current, to: f, level: null });
                }}
                className="flex items-center gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <FacultyEmblem faculty={f} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    {f.name}
                    {f.visiting && (
                      <Badge variant="outline" className="border-faculty/30 bg-faculty/10 font-normal text-faculty">
                        en visite
                      </Badge>
                    )}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {f.years.map((y) => `${y.name} · jusqu'au ${formatDate(y.expiresAt)}`).join(", ")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                  <span className="hidden sm:inline">Aller à {f.name}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
