"use client";

import { ChevronDown, FileText, ListChecks } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** "Créer une session" opening both builders of the year (empty states of favorites and statistics). */
export function CreateSessionMenu({ yearSlug }: { yearSlug: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="gap-1.5 rounded-xl">
          Créer une session <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="min-w-56">
        <DropdownMenuItem asChild>
          <FacultyLink href={`/sessions/new/qcm?year=${yearSlug}`}>
            <ListChecks className="text-qcm" aria-hidden="true" /> Session par questions
          </FacultyLink>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <FacultyLink href={`/sessions/new/exam?year=${yearSlug}`}>
            <FileText className="text-qcs" aria-hidden="true" /> Session par examen
          </FacultyLink>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
