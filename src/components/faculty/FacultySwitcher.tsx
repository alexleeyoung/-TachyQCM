"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronsUpDown, LayoutGrid } from "lucide-react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { FacultyMenuRowLabel } from "@/components/faculty/FacultyMenuRow";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useFacultyMenu } from "@/components/faculty/use-faculty-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PICKER_PATH, switchFacultyPath } from "@/lib/faculty/paths";
import type { FacultyRef } from "@/types/faculty";

function SwitcherTrigger({ className }: { className?: string }) {
  const current = useFaculty();
  return (
    <DropdownMenuTrigger asChild>
      <Button
        variant="ghost"
        size="sm"
        className={`gap-1.5 rounded-xl px-1.5 sm:px-2 ${className ?? ""}`}
        aria-label={`Faculté : ${current.name}. Changer de faculté`}
      >
        <FacultyEmblem faculty={current} size="sm" className="size-6 rounded-md text-[0.5625rem]" />
        <span className="hidden font-medium lg:inline">{current.name}</span>
        {/* Phones: the emblem alone, so the top bar fits in 375px */}
        <ChevronsUpDown className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
  );
}

function AllFacultiesItem() {
  return (
    <DropdownMenuItem asChild>
      <Link href={PICKER_PATH}>
        <LayoutGrid /> Toutes les facultés…
      </Link>
    </DropdownMenuItem>
  );
}

/** Staff: switches faculty, keeping the same page when it exists there (`?year=` is dropped). */
export function FacultySwitcher({ faculties }: { faculties: FacultyRef[] }) {
  const current = useFaculty();
  const pathname = usePathname();

  return (
    <DropdownMenu>
      <SwitcherTrigger />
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
        <AllFacultiesItem />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The "Ma faculté" / "Visiter" groups as menu items: the top bar switcher (from 768px) and the
 * user menu (phones) both render them.
 */
export function FacultyMenuItems() {
  const { mine, visit, hrefFor, isCurrent, travelOnClick } = useFacultyMenu();
  const groups = [
    { label: "Ma faculté", rows: mine },
    { label: "Visiter", rows: visit },
  ].filter((g) => g.rows.length > 0);

  return (
    <>
      {groups.map((g, i) => (
        <DropdownMenuGroup key={g.label}>
          {i > 0 && <DropdownMenuSeparator />}
          <DropdownMenuLabel className="text-xs text-muted-foreground">{g.label}</DropdownMenuLabel>
          {g.rows.map((row) => {
            const active = isCurrent(row);
            return (
              <DropdownMenuItem key={row.level.facultyYearId} asChild>
                <Link href={hrefFor(row)} aria-current={active ? "true" : undefined} onClick={travelOnClick(row)}>
                  <FacultyMenuRowLabel row={row} />
                  {active && <Check className="text-primary" aria-hidden="true" />}
                </Link>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      ))}
    </>
  );
}

/**
 * Students (cross-faculty part 2, V6): from 2 faculties they can open, the same level in every
 * faculty. From 768px only: on phones the list lives in the user menu and the sidebar.
 */
export function StudentFacultySwitcher() {
  const { show } = useFacultyMenu();
  if (!show) return null;
  return (
    <DropdownMenu>
      <SwitcherTrigger className="max-md:hidden" />
      <DropdownMenuContent align="end" className="w-72">
        <FacultyMenuItems />
        <DropdownMenuSeparator />
        <AllFacultiesItem />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
