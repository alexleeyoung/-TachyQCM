import { NotebookPen } from "lucide-react";

import { cn } from "@/lib/utils";

interface NoteIconProps {
  hasNote: boolean;
  className?: string;
}

/** Note icon; a red "1" badge on its corner when the question has a note. */
export function NoteIcon({ hasNote, className }: NoteIconProps) {
  return (
    <span className="relative inline-flex shrink-0">
      <NotebookPen className={cn("size-4", className)} aria-hidden="true" />
      {hasNote && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 flex size-3.5 items-center justify-center rounded-full bg-danger text-[9px] leading-none font-bold text-danger-foreground ring-2 ring-card"
        >
          1
        </span>
      )}
    </span>
  );
}
