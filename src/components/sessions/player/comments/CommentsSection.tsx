"use client";

import { ChevronDown, MessageCircle } from "lucide-react";
import { useState } from "react";

import { CommentsPanel } from "@/components/sessions/player/comments/CommentsPanel";
import { useComments } from "@/components/sessions/player/comments/CommentsProvider";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

interface CommentsSectionProps {
  questionId: string;
  /** From the correction payload. */
  initialCount: number;
  /** Position of the question, for the ids. */
  position: number;
}

/**
 * "Commentaires (12)" under a corrected question. Desktop: opens inline (choice kept on the
 * device); phones: a bottom sheet. Rendered only once the correction is shown (no spoilers).
 */
export function CommentsSection({ questionId, initialCount, position }: CommentsSectionProps) {
  const ctx = useComments();
  const [count, setCount] = useState(initialCount);
  if (!ctx) return null;
  const { sessionId, inline, expanded, setExpanded, sheetFor, setSheetFor } = ctx;
  const panelId = `comments-${position}`;
  const label = count > 0 ? `Commentaires (${count})` : "Commenter";

  if (inline) {
    return (
      <section aria-label="Commentaires" className="grid gap-3 rounded-2xl border bg-card/60 p-3 sm:p-4" data-no-swipe>
        <Button
          variant="ghost"
          className="h-10 justify-between px-2 font-semibold"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="flex items-center gap-2">
            <MessageCircle aria-hidden="true" /> {label}
          </span>
          <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
            <span className="max-lg:hidden">Touche O</span>
            <ChevronDown className={cn("transition-transform motion-reduce:transition-none", expanded && "rotate-180")} aria-hidden="true" />
          </span>
        </Button>
        {expanded && (
          <div id={panelId} className="px-1 motion-safe:animate-rise-in">
            <CommentsPanel sessionId={sessionId} questionId={questionId} onCount={setCount} />
          </div>
        )}
      </section>
    );
  }

  const open = sheetFor === questionId;
  return (
    <>
      <Button variant="outline" className="h-11 justify-start gap-2 rounded-2xl font-semibold" onClick={() => setSheetFor(questionId)}>
        <MessageCircle aria-hidden="true" /> {label}
      </Button>
      <Drawer open={open} onOpenChange={(o) => setSheetFor(o ? questionId : null)}>
        <DrawerContent className="max-h-[92dvh]" data-no-swipe>
          <DrawerHeader className="text-left">
            <DrawerTitle>Commentaires</DrawerTitle>
            <DrawerDescription>Ce que les autres étudiants disent de cette question.</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4">
            {open && <CommentsPanel sessionId={sessionId} questionId={questionId} onCount={setCount} sheet />}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
