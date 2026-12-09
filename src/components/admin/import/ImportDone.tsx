"use client";

import Link from "next/link";
import { ArrowRight, CircleCheck, Undo2, Upload } from "lucide-react";
import { useState } from "react";

import { UndoImportDialog } from "@/components/admin/import/UndoImportDialog";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { plural } from "@/lib/format";
import type { CommitImportResult, ImportExamOption } from "@/types/admin-import";

interface ImportDoneProps {
  result: CommitImportResult;
  exam: ImportExamOption | null;
  /** Admins review the drafts; sub admins find them in "Mes questions". */
  canPublish: boolean;
  onAnother: () => void;
}

function statusText(result: CommitImportResult): string {
  if (result.published) return "Publiées";
  if (result.sentToReview) return "En relecture";
  return "En brouillon";
}

/** Importé ✓: where the questions went, what to do next, and the 24 h undo. */
export function ImportDone({ result, exam, canPublish, onAnother }: ImportDoneProps) {
  const { path } = useWorkPaths();
  const [undoing, setUndoing] = useState(false);
  const [undone, setUndone] = useState(false);

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-start gap-3">
          <CircleCheck className="mt-0.5 size-6 shrink-0 text-emerald-600 motion-safe:animate-pop-in" aria-hidden="true" />
          <div className="grid gap-1">
            <p className="font-semibold" role="status">
              {undone
                ? "Import annulé."
                : `${plural(result.questions, "question")} importée${result.questions > 1 ? "s" : ""}${result.cases > 0 ? `, dont ${plural(result.cases, "cas clinique")}` : ""}.`}
            </p>
            <p className="text-sm text-muted-foreground">
              {undone
                ? "Les questions de cet import sont dans la corbeille."
                : `${statusText(result)} à la fin de ${exam?.label ?? "l'examen"}. Ajoute les images dans l'éditeur.`}
              {!undone && !canPublish && !result.sentToReview && " Envoie-les en relecture depuis « Mes questions » quand elles sont prêtes."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={path(`/exams/${result.examId}`)}>
              Ouvrir l&apos;examen <ArrowRight />
            </Link>
          </Button>
          {!result.published && !undone && (
            <Button variant="outline" asChild>
              {canPublish ? (
                <Link href={path("/questions?tab=review")}>Relire les brouillons</Link>
              ) : (
                <Link href={path("/questions")}>Mes questions</Link>
              )}
            </Button>
          )}
          <Button variant="outline" onClick={onAnother}>
            <Upload /> Importer un autre fichier
          </Button>
          {!undone && (
            <Button variant="ghost" onClick={() => setUndoing(true)}>
              <Undo2 /> Annuler l&apos;import
            </Button>
          )}
        </div>
      </CardContent>
      <UndoImportDialog
        target={undoing ? { id: result.importId, questions: result.questions, published: result.published } : null}
        onClose={() => setUndoing(false)}
        onUndone={() => setUndone(true)}
      />
    </Card>
  );
}
