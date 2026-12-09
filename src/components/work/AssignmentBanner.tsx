"use client";

import { CircleCheck, RotateCcw, TriangleAlert, UserRound } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { setAssignmentDoneAction } from "@/actions/admin/team";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import type { ExamAssignee } from "@/types/admin-team";

interface AssignmentBannerProps {
  faculty: string;
  examId: string;
  assignee: ExamAssignee | null | undefined;
  viewerId: string;
}

/**
 * Workspace exam page (T1 / T2): "Attribué à toi" with "Terminé", or, when someone else
 * is typing it, a warning (typing stays allowed: decision T2).
 */
export function AssignmentBanner({ faculty, examId, assignee, viewerId }: AssignmentBannerProps) {
  const [pending, start] = useTransition();
  if (!assignee) return null;
  const done = assignee.doneAt !== null;

  if (assignee.id !== viewerId) {
    if (done) {
      return (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CircleCheck className="size-4 text-correct" aria-hidden="true" /> Saisi par {assignee.name}, terminé le {formatShortDate(assignee.doneAt!)}.
        </p>
      );
    }
    return (
      <Alert className="border-amber-500/40 bg-amber-500/8">
        <TriangleAlert className="text-amber-700 dark:text-amber-400" aria-hidden="true" />
        <AlertTitle>Attribué à {assignee.name}</AlertTitle>
        <AlertDescription>
          Cet examen est en cours de saisie par {assignee.name}. Tu peux quand même y ajouter des questions : vérifie d&apos;abord ce qui est déjà saisi
          pour éviter les doublons.
        </AlertDescription>
      </Alert>
    );
  }

  function toggle() {
    start(async () => {
      const result = await setAssignmentDoneAction({ faculty, examId, done: !done });
      if (!result.success) return void toast.error(result.error);
      toast.success(done ? "Examen rouvert." : "Examen marqué comme terminé.");
    });
  }

  return (
    <Alert className={done ? "border-correct/40 bg-correct/8" : "border-primary/40 bg-primary/8"}>
      {done ? <CircleCheck className="text-correct" aria-hidden="true" /> : <UserRound className="text-primary" aria-hidden="true" />}
      <AlertTitle>{done ? `Tu l'as marqué comme terminé le ${formatShortDate(assignee.doneAt!)}` : "Cet examen t'est attribué"}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{done ? "Rouvre-le si tu dois encore y ajouter des questions." : "Quand toutes ses questions sont saisies, marque-le comme terminé."}</span>
        <Button size="sm" variant={done ? "outline" : "default"} onClick={toggle} loading={pending}>
          {done ? <RotateCcw aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
          {done ? "Rouvrir" : "Terminé"}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
