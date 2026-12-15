import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import type { SwitcherRow } from "@/lib/faculty/visits";

/** One "3ème année · Oran" row of the "Autres facultés" menus: emblem on the faculty color, then the text. */
export function FacultyMenuRowLabel({ row }: { row: SwitcherRow }) {
  return (
    <>
      <span data-faculty-color={row.faculty.color} className="contents">
        <FacultyEmblem faculty={row.faculty} size="sm" className="size-6 rounded-md text-[0.5625rem]" />
      </span>
      <span className="min-w-0 flex-1 truncate">
        {row.level.name} <span className="text-muted-foreground">· {row.faculty.name}</span>
      </span>
    </>
  );
}
