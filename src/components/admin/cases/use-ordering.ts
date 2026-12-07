"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { moveBlockAction, moveInCaseAction, moveToCaseAction } from "@/actions/admin/cases";
import type { MoveTarget } from "@/components/admin/cases/MoveToPositionDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import type { ActionResult } from "@/lib/admin/action-result";
import type { BlockKind } from "@/lib/admin/ordering";

/** What "Déplacer en position…" will move once a place is typed. */
type Pending =
  | (MoveTarget & { kind: "block"; examId: string; block: { kind: BlockKind; id: string } })
  | (MoveTarget & { kind: "inCase"; caseId: string; questionId: string });

/**
 * The exam order actions with one pending state: every control is disabled while a move
 * runs, the page refreshes with the new order when it's done (the server renumbers).
 */
export function useOrdering() {
  const { slug: faculty } = useFaculty();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<Pending | null>(null);

  function run(call: () => Promise<ActionResult<unknown>>, success?: string) {
    start(async () => {
      const res = await call();
      if (!res.success) return void toast.error(res.error);
      setTarget(null);
      if (success) toast.success(success);
    });
  }

  return {
    pending,
    target,
    closeTarget: () => setTarget(null),
    askPosition: setTarget,
    moveBlock: (examId: string, block: { kind: BlockKind; id: string }, to: number) => run(() => moveBlockAction({ faculty, examId, block, to })),
    moveInCase: (caseId: string, questionId: string, to: number) => run(() => moveInCaseAction({ faculty, caseId, questionId, to })),
    moveToCase: (questionId: string, caseId: string | null, label: string) =>
      run(() => moveToCaseAction({ faculty, questionId, caseId }), caseId ? `Question mise dans le ${label}.` : "Question sortie du cas."),
    /** Runs the "Déplacer en position…" target to this place. */
    moveTargetTo(to: number) {
      if (!target) return;
      if (target.kind === "block") run(() => moveBlockAction({ faculty, examId: target.examId, block: target.block, to }), "Déplacé.");
      else run(() => moveInCaseAction({ faculty, caseId: target.caseId, questionId: target.questionId, to }), "Déplacée.");
    },
  };
}

export type Ordering = ReturnType<typeof useOrdering>;
