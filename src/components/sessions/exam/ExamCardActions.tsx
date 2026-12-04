"use client";

import { BarChart3, EllipsisVertical, Play, RotateCcw } from "lucide-react";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useTransition } from "react";
import { toast } from "sonner";

import { createExamMistakesSessionAction } from "@/actions/sessions";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Spinner } from "@/components/shared/Spinner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ExamMine } from "@/lib/sessions/exams";

interface ExamCardActionsProps {
  yearId: string;
  examId: string;
  /** For screen-reader names ("Options de Externat Alger 2024 · P2"). */
  label: string;
  mine: ExamMine;
}

/**
 * Reprendre (an open session of this exam alone), and a menu with "Refaire mes
 * erreurs" (wrong latest answers, new session) and "Voir mes résultats".
 */
export function ExamCardActions({ yearId, examId, label, mine }: ExamCardActionsProps) {
  const [creating, startTransition] = useTransition();
  const canRetry = mine.status !== "todo" && mine.wrong > 0;
  const resultsId = mine.lastCompletedSessionId;

  function retryMistakes() {
    startTransition(async () => {
      const result = await createExamMistakesSessionAction({ yearId, examId });
      // Only failures come back: a success redirects to the player
      if (result && !result.success) toast.error(result.error);
    });
  }

  if (!mine.openSessionId && !canRetry && !resultsId) return null;

  return (
    <div className="flex shrink-0 items-center gap-1">
      {mine.openSessionId && (
        <Button asChild size="sm" variant="secondary" className="h-7 rounded-lg px-2.5 text-xs">
          <FacultyLink href={`/sessions/${mine.openSessionId}`} aria-label={`Reprendre ${label}`}>
            <LinkPendingIcon>
              <Play />
            </LinkPendingIcon>
            Reprendre
          </FacultyLink>
        </Button>
      )}
      {(canRetry || resultsId) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="size-7 rounded-lg" aria-label={`Options de ${label}`} disabled={creating}>
              {creating ? <Spinner /> : <EllipsisVertical />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canRetry && (
              <DropdownMenuItem onSelect={retryMistakes}>
                <RotateCcw className="text-wrong" aria-hidden="true" />
                Refaire mes erreurs ({mine.wrong})
              </DropdownMenuItem>
            )}
            {resultsId && (
              <DropdownMenuItem asChild>
                <FacultyLink href={`/sessions/${resultsId}`}>
                  <BarChart3 aria-hidden="true" />
                  Voir mes résultats
                </FacultyLink>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
