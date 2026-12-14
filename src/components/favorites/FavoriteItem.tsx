"use client";

import { ChevronDown, NotebookPen, Star } from "lucide-react";

import { FavoriteDetailPanel, type DetailState } from "@/components/favorites/FavoriteDetailPanel";
import { Highlight } from "@/components/sessions/exam/Highlight";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FavoriteRow } from "@/types/favorites";

interface FavoriteItemProps {
  row: FavoriteRow;
  terms: string[];
  now: number;
  open: boolean;
  detail: DetailState | undefined;
  onToggle: () => void;
  onRetry: () => void;
  onRemove: () => void;
}

/** One starred question: type, course › module, exam, excerpt and note; opens the question below. */
export function FavoriteItem({ row, terms, now, open, detail, onToggle, onRemove, onRetry }: FavoriteItemProps) {
  const meta = TYPE_FILTER_META[row.kind];
  const Icon = meta.icon;
  const panelId = `favorite-${row.questionId}`;

  return (
    <li className={cn("rounded-2xl border border-l-4 bg-card shadow-card", meta.border)}>
      <div className="flex items-start gap-2 p-3 sm:p-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="grid min-w-0 flex-1 gap-1.5 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span className={cn("inline-flex items-center gap-1 font-semibold", meta.text)}>
              <Icon className="size-3.5" aria-hidden="true" />
              {meta.label}
            </span>
            <span className="min-w-0">
              <Highlight text={row.courseName} terms={terms} /> › <Highlight text={row.moduleName} terms={terms} />
            </span>
          </span>
          <span className="line-clamp-2 text-[15px] leading-relaxed break-words">
            <Highlight text={row.excerpt} terms={terms} />
          </span>
          {row.note && (
            <span className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <NotebookPen className="mt-0.5 size-3.5 shrink-0" aria-label="Ma note" />
              <span className="line-clamp-2 break-words">
                <Highlight text={row.note} terms={terms} />
              </span>
            </span>
          )}
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span>
              <Highlight text={row.examLabel} terms={terms} />
            </span>
            <span aria-hidden="true">·</span>
            <span>ajouté {formatRelative(row.createdAt, now)}</span>
          </span>
        </button>
        <div className="flex shrink-0 flex-col items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onRemove}
                aria-label="Retirer des favoris"
                className="flex size-9 items-center justify-center rounded-full text-amber-500 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Star className="size-5 fill-current" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Retirer des favoris</TooltipContent>
          </Tooltip>
          <ChevronDown
            className={cn("size-4 text-muted-foreground transition-transform duration-150", open && "rotate-180")}
            aria-hidden="true"
          />
        </div>
      </div>
      {open && (
        <div id={panelId} className="border-t p-3 sm:p-4">
          <FavoriteDetailPanel state={detail ?? { status: "loading" }} onRetry={onRetry} />
        </div>
      )}
    </li>
  );
}
