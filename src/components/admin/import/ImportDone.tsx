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
  onAnother: () => void;
}

/** Importé ✓: where the questions went, what to do next, and the 24 h undo. */
export function ImportDone({ result, exam, onAnother }: ImportDoneProps) {
  const { path } = useWorkPaths();
  const [undoing, setUndoing] = useState(false);
  const [undone, setUndone] = useState(false);

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-start gap-3">
          <CircleCheck className="mt-0.5 size-6 shrink-0 text-success motion-safe:animate-pop-in" aria-hidden="true" />
          <div className="grid gap-1">
            <p className="font-semibold" role="status">
              {undone
                ? "Import annulé."
                : `${plural(result.questions, "question")} importée${result.questions > 1 ? "s" : ""}${result.cases > 0 ? `, dont ${plural(result.cases, "cas clinique")}` : ""}.`}
            </p>
            <p className="text-sm text-muted-foreground">
              {undone
                ? "Les questions de cet import sont dans la corbeille."
                : `Publiées à la fin de ${exam?.label ?? "l'examen"} : les étudiants les voient déjà. Ajoute les images dans l'éditeur.`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={path(`/exams/${result.examId}`)}>
              Ouvrir l&apos;examen <ArrowRight />
            </Link>
          </Button>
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
        target={undoing ? { id: result.importId, questions: result.questions } : null}
        onClose={() => setUndoing(false)}
        onUndone={() => setUndone(true)}
      />
    </Card>
  );
}
