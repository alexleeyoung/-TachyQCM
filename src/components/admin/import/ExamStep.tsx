"use client";

import Link from "next/link";
import { ArrowRight, Download, Plus } from "lucide-react";
import { useState } from "react";

import { ExamFormSheet } from "@/components/admin/exams/ExamFormSheet";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { examExportHref } from "@/lib/admin/import/links";
import { plural } from "@/lib/format";
import type { ExamFormOptions } from "@/types/admin-exams";
import type { ImportExamOption } from "@/types/admin-import";

interface ExamStepProps {
  exams: ImportExamOption[];
  exam: ImportExamOption | null;
  /** May be set before the list knows it (an exam just created). */
  examId: string | null;
  /** null: no "Nouvel examen" (sub admins import into existing exams only). */
  formOptions: ExamFormOptions | null;
  /** A preview is open: the exam can't change under it. */
  locked: boolean;
  onChoose: (id: string | null) => void;
}

function groupByModule(exams: readonly ImportExamOption[]): { title: string; exams: ImportExamOption[] }[] {
  const groups = new Map<string, { title: string; exams: ImportExamOption[] }>();
  for (const e of exams) {
    const key = `${e.studyYearName} · ${e.moduleName}`;
    const group = groups.get(key) ?? { title: key, exams: [] };
    group.exams.push(e);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** ① The exam the questions go into: an existing one of this faculty, or a new one (admins). */
export function ExamStep({ exams, exam, examId, formOptions, locked, onChoose }: ExamStepProps) {
  const [creating, setCreating] = useState(false);
  const { slug, path } = useWorkPaths();
  const emptyText = formOptions ? "Aucun examen : crée-le" : "Aucun examen : demande-le à un admin";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">1. Examen</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={examId ?? ""} onValueChange={(v) => onChoose(v || null)} disabled={locked}>
            <SelectTrigger className="w-full sm:max-w-md" aria-label="Examen">
              <SelectValue placeholder={exams.length > 0 ? "Choisir un examen" : emptyText} />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              {groupByModule(exams).map((group) => (
                <SelectGroup key={group.title}>
                  <SelectLabel>{group.title}</SelectLabel>
                  {group.exams.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.label} · {plural(e.questionsCount, "question")}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          {formOptions && (
            <Button variant="outline" onClick={() => setCreating(true)} disabled={locked}>
              <Plus /> Nouvel examen
            </Button>
          )}
        </div>
        {!formOptions && <p className="text-xs text-muted-foreground">Examen manquant ? Demande-le à un admin.</p>}

        {locked && <p className="text-xs text-muted-foreground">Annule la vérification pour changer d&apos;examen.</p>}
        {exam && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>
              {exam.questionsCount > 0
                ? `${plural(exam.questionsCount, "question")} déjà : l'import s'ajoute à la suite.`
                : "Examen vide : l'import le remplit dans l'ordre du fichier."}
            </span>
            <Link href={path(`/exams/${exam.id}`)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Ouvrir l&apos;examen <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
            {exam.questionsCount > 0 && (
              <a href={examExportHref(slug, exam.id, "xlsx")} download className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <Download className="size-3.5" aria-hidden="true" /> Exporter cet examen (.xlsx)
              </a>
            )}
          </div>
        )}
        {examId && !exam && <p className="text-sm text-muted-foreground">Examen créé : chargement…</p>}
      </CardContent>

      {creating && formOptions && (
        <ExamFormSheet target={{ mode: "create" }} options={formOptions} onClose={() => setCreating(false)} onCreated={(id) => onChoose(id)} />
      )}
    </Card>
  );
}
