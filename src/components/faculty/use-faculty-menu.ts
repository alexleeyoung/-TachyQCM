"use client";

import type { MouseEvent } from "react";
import { usePathname } from "next/navigation";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useFacultyTravel } from "@/components/faculty/travel/FacultyTravelProvider";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { switchFacultyPath } from "@/lib/faculty/paths";
import { isPlainClick, startsTravel } from "@/lib/faculty/travel";
import { showsFacultySwitcher, switcherGroups, type SwitcherRow } from "@/lib/faculty/visits";

/**
 * The student's "Autres facultés" menu (cross-faculty part 2), shared by the top bar switcher,
 * the user menu and the sidebar: "Ma faculté" and "Visiter" rows from the shell data.
 */
export function useFacultyMenu() {
  const { visits } = useShellData();
  const current = useFaculty();
  const pathname = usePathname();
  const { year } = useSelectedYear();
  const { start } = useFacultyTravel();
  const { mine, visit } = switcherGroups(visits);

  return {
    show: showsFacultySwitcher(visits),
    mine,
    visit,
    /** The same page in that faculty when it exists there, else its dashboard, on that level. */
    hrefFor: (row: SwitcherRow) => `${switchFacultyPath(pathname, row.faculty.slug)}?year=${row.level.slug}`,
    isCurrent: (row: SwitcherRow) => row.faculty.id === current.id && row.level.slug === year?.slug,
    /** The travel splash when the row opens another faculty in this tab (faculty travel splash, J1). */
    travelOnClick: (row: SwitcherRow) => (e: MouseEvent) => {
      if (!isPlainClick(e) || !startsTravel(current.id, row.faculty.id)) return;
      start({ from: current, to: row.faculty, level: row.level });
    },
  };
}
