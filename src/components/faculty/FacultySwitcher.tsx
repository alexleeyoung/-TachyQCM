"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronsUpDown, LayoutGrid } from "lucide-react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PICKER_PATH, switchFacultyPath } from "@/lib/faculty/paths";
import type { FacultyRef } from "@/types/faculty";

/** Switches faculty, keeping the same page when it exists there (`?year=` is dropped). */
export function FacultySwitcher({ faculties }: { faculties: FacultyRef[] }) {
  const current = useFaculty();
  const pathname = usePathname();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5 rounded-xl px-1.5 sm:px-2" aria-label={`Faculté : ${current.name}. Changer de faculté`}>
          <FacultyEmblem faculty={current} size="sm" className="size-6 rounded-md text-[0.5625rem]" />
          <span className="hidden font-medium lg:inline">{current.name}</span>
          {/* Phones: the emblem alone, so the top bar fits in 375px */}
          <ChevronsUpDown className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Mes facultés</DropdownMenuLabel>
        {faculties.map((f) => {
          const active = f.id === current.id;
          return (
            <DropdownMenuItem key={f.id} asChild>
              <Link href={switchFacultyPath(pathname, f.slug)} aria-current={active ? "true" : undefined}>
                <span data-faculty-color={f.color} className="contents">
                  <FacultyEmblem faculty={f} size="sm" className="size-6 rounded-md text-[0.5625rem]" />
                </span>
                <span className="flex-1 truncate">{f.name}</span>
                {active && <Check className="text-primary" aria-hidden="true" />}
              </Link>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={PICKER_PATH}>
            <LayoutGrid /> Toutes les facultés…
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
