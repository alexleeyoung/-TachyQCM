"use client";

import { FolderInput, GitMerge, Pencil, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { renameCourseAction } from "@/actions/admin/modules";
import { ReorderButtons, RowMenu } from "@/components/admin/kit/RowControls";
import { InlineNameInput } from "@/components/admin/structure/InlineNameInput";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { COURSE_NAME_MAX } from "@/lib/admin/courses";
import type { MoveDirection } from "@/lib/admin/reorder";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminCourse, AdminModule } from "@/types/admin-structure";

interface CourseRowProps {
  course: AdminCourse;
  isFirst: boolean;
  isLast: boolean;
  /** Other modules of the year (targets of "Déplacer vers…"). */
  otherModules: AdminModule[];
  /** Another course of the module exists (merge target). */
  canMerge: boolean;
  onMove: (direction: MoveDirection) => void;
  onMerge: () => void;
  onMoveToModule: (moduleId: string) => void;
  onDelete: () => void;
}

/** One course: order, name (rename in place: pencil or double-click), question counts, ⋮ menu. */
export function CourseRow({ course, isFirst, isLast, otherModules, canMerge, onMove, onMerge, onMoveToModule, onDelete }: CourseRowProps) {
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const movable = course.questionsTotal === 0;
  const { slug: faculty } = useFaculty();

  function rename(name: string) {
    startTransition(async () => {
      const result = await renameCourseAction({ faculty, id: course.id, name, expectedName: course.name });
      if (!result.success) return setError(result.fieldErrors?.name?.[0] ?? result.error);
      toast.success("Cours renommé.");
      setError(null);
      setRenaming(false);
    });
  }

  return (
    <li className="flex items-start gap-2 px-2 py-1.5 md:items-center">
      <div className="pt-1 md:w-18 md:pt-0">
        <ReorderButtons name={course.name} isFirst={isFirst} isLast={isLast} onMove={onMove} />
      </div>

      <div className="min-w-0 flex-1 md:grid md:grid-cols-[1fr_5rem_5rem_5rem] md:items-center md:gap-2">
        {renaming ? (
          <InlineNameInput
            label={`Renommer ${course.name}`}
            initialValue={course.name}
            maxLength={COURSE_NAME_MAX}
            pending={pending}
            error={error}
            onSave={rename}
            onCancel={() => {
              setRenaming(false);
              setError(null);
            }}
          />
        ) : (
          <p className="min-h-8 py-1.5 text-sm font-medium wrap-break-word" onDoubleClick={() => setRenaming(true)} title="Double-clic pour renommer">
            {course.name}
          </p>
        )}
        <Stat value={course.published} label="publiées" />
        <Stat value={course.drafts} label="brouillons" muted />
        <Stat value={course.examsCount} label="examens" />
        <p className="text-xs text-muted-foreground md:hidden">
          {plural(course.published, "publiée")} · {plural(course.drafts, "brouillon")} · {plural(course.examsCount, "examen")}
        </p>
      </div>

      <div className="flex justify-end md:w-10">
        <RowMenu name={course.name}>
          <DropdownMenuItem onSelect={() => setRenaming(true)}>
            <Pencil /> Renommer
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canMerge} onSelect={onMerge}>
            <GitMerge /> Fusionner dans…
          </DropdownMenuItem>
          {movable && otherModules.length > 0 ? (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderInput /> Déplacer vers…
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                {otherModules.map((m) => (
                  <DropdownMenuItem key={m.id} onSelect={() => onMoveToModule(m.id)}>
                    {m.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ) : (
            <DropdownMenuItem disabled className="h-auto flex-col items-start gap-0.5">
              <span className="flex items-center gap-2">
                <FolderInput /> Déplacer vers…
              </span>
              <span className="text-xs">
                {movable ? "Aucun autre module dans cette année." : "Il a des questions : il reste dans le module de leurs examens."}
              </span>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 /> Supprimer
          </DropdownMenuItem>
        </RowMenu>
      </div>
    </li>
  );
}

function Stat({ value, label, muted = false }: { value: number; label: string; muted?: boolean }) {
  return (
    <p className={cn("hidden text-right text-sm tabular-nums md:block", muted && value === 0 && "text-muted-foreground")}>
      {value}
      <span className="sr-only"> {label}</span>
    </p>
  );
}
