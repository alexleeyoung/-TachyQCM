"use client";

import { ChevronDown, Circle, CircleCheck, CircleDot, CircleHelp, CircleX, Ellipsis, Flag, Star, TriangleAlert } from "lucide-react";

import { NoteIcon } from "@/components/sessions/player/NoteIcon";
import { useEffect, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { QuestionBody, type QuestionBodyProps } from "@/components/sessions/player/QuestionBody";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { ROW_STATUS_TEXT, type RowStatus } from "@/lib/sessions/case-view";
import { cn } from "@/lib/utils";
import type { PlayerQuestion, PlayerQuestionType } from "@/types/player";

type BodyProps = Omit<QuestionBodyProps, "question" | "titleAs" | "titleRef">;

interface CaseQuestionItemProps extends BodyProps {
  /** 1-based number of the question in the case. */
  index: number;
  position: number;
  total: number;
  type: PlayerQuestionType;
  /** null while its block loads. */
  question: PlayerQuestion | undefined;
  status: RowStatus;
  flagged: boolean;
  open: boolean;
  /** Last opened row (keys and top bar act on it). */
  focused: boolean;
  /** Hide the result colors (exam not finished). */
  hideResults: boolean;
  onOpenChange: () => void;
  onFlag: () => void;
  onFavorite: () => void;
}

function StatusIcon({ status }: { status: RowStatus }) {
  const cls = "size-4 shrink-0";
  if (status === "correct") return <CircleCheck className={cn(cls, "text-correct")} aria-hidden="true" />;
  if (status === "wrong") return <CircleX className={cn(cls, "text-wrong")} aria-hidden="true" />;
  if (status === "pending") return <CircleHelp className={cn(cls, "text-qroc")} aria-hidden="true" />;
  if (status === "answered") return <CircleDot className={cn(cls, "text-primary")} aria-hidden="true" />;
  return <Circle className={cn(cls, "text-muted-foreground/50")} aria-hidden="true" />;
}

/** One question of a clinical case: a header row that opens to the question itself. */
export function CaseQuestionItem(props: CaseQuestionItemProps) {
  const { index, position, total, type, question: q, open, focused, flagged, hideResults } = props;
  const status: RowStatus = hideResults && props.status !== "todo" ? "answered" : props.status;
  const meta = TYPE_FILTER_META[type];
  const bodyId = `case-row-${position}`;
  const root = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);

  // A row opened by the player (auto-advance, map, keys) comes into view
  useEffect(() => {
    if (open && !wasOpen.current && focused) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
    wasOpen.current = open;
  }, [open, focused]);

  return (
    <div
      ref={root}
      className={cn(
        "min-w-0 scroll-mt-20 rounded-2xl border bg-card shadow-card transition-colors motion-reduce:transition-none",
        focused && open && "border-cas-clinique/40",
      )}
    >
      <div className="flex items-center gap-1 pr-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={props.onOpenChange}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-6"
        >
          <StatusIcon status={status} />
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">Question {index}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              · {position}/{total}
            </span>
            <Badge variant="outline" className={cn("gap-1", meta.text)}>
              <meta.icon aria-hidden="true" /> {type}
            </Badge>
            {q && <span className="truncate text-xs text-muted-foreground max-sm:hidden">{q.courseName}</span>}
            <span className="sr-only">, {ROW_STATUS_TEXT[status]}{flagged ? ", signalée" : ""}{q?.favorite ? ", favori" : ""}</span>
          </span>
          {flagged && <Flag className="size-4 shrink-0 fill-current text-qroc" aria-hidden="true" />}
          {q?.favorite && <Star className="size-4 shrink-0 fill-current text-qroc" aria-hidden="true" />}
          {q?.note && <NoteIcon hasNote className="text-muted-foreground" />}
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions de la question ${index}`} disabled={!q}>
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onSelect={props.onFlag}>
              <Flag className={cn(flagged && "fill-qroc text-qroc")} />
              {flagged ? "Retirer le signalement" : "Signaler pour révision"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onFavorite}>
              <Star className={cn(q?.favorite && "fill-qroc text-qroc")} />
              {q?.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onNote}>
              <NoteIcon hasNote={Boolean(q?.note)} /> Ma note
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onReport}>
              <TriangleAlert /> Signaler une erreur
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {open && (
        <div id={bodyId} className="grid gap-4 border-t px-4 pt-4 pb-4 motion-safe:animate-rise-in sm:px-6 sm:pb-6">
          {q ? (
            <QuestionBody {...props} question={q} titleAs="h3" />
          ) : (
            <div className="grid gap-2" aria-busy="true">
              <span className="sr-only">Chargement de la question…</span>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
