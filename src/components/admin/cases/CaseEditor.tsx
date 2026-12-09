"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, EllipsisVertical, FileQuestion, Lock, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type ClipboardEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { createCaseAction, deleteCaseAction, updateCaseAction } from "@/actions/admin/cases";
import { MixedCaseWarning } from "@/components/admin/cases/MixedCaseWarning";
import { MoveToPositionDialog } from "@/components/admin/cases/MoveToPositionDialog";
import { useOrdering } from "@/components/admin/cases/use-ordering";
import { CaseQuestionControls, QuestionRow } from "@/components/admin/exams/ExamOutline";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { ImageField } from "@/components/questions/editor/ImageField";
import { pastedImage, useImageUpload } from "@/components/questions/editor/use-image-upload";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { defaultImageAlt } from "@/lib/admin/content-image";
import { plural } from "@/lib/format";
import { CASE_STATEMENT_MAX, caseFieldsSchema, caseFormErrors, type CaseFormValues } from "@/lib/validations/admin/cases";
import type { CaseEditorData } from "@/types/admin-cases";

export interface CasePaths {
  exam: string;
  /** Prefix of a case page: `${caseBase}${id}`. */
  caseBase: string;
  /** Prefix of a question's editor: `${questionBase}${id}`. */
  questionBase: string;
}

interface CaseEditorProps {
  data: CaseEditorData;
  faculty: string;
  paths: CasePaths;
  imagesEnabled: boolean;
}

/**
 * A clinical case: its statement and image (form), then its questions in order with
 * "+ Question" (the question editor inside the case), ↑ / ↓ and "Sortir du cas".
 */
export function CaseEditor({ data, faculty, paths, imagesEnabled }: CaseEditorProps) {
  const { exam, clinicalCase, canEdit } = data;
  const router = useRouter();
  const initial: CaseFormValues = {
    statement: clinicalCase?.statement ?? "",
    imageUrl: clinicalCase?.imageUrl ?? "",
    imageAlt: clinicalCase?.imageAlt ?? "",
  };
  const [values, setValues] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, startSave] = useTransition();
  const image = useImageUpload(faculty);
  const statementRef = useRef<HTMLTextAreaElement>(null);

  const number = clinicalCase?.number ?? data.nextNumber;
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const errors = showErrors ? caseFormErrors(values) : {};
  const update = (patch: Partial<CaseFormValues>) => setValues((v) => ({ ...v, ...patch }));
  const caseHref = (id: string) => `${paths.caseBase}${id}`;

  useEffect(() => {
    if (!clinicalCase) statementRef.current?.focus();
  }, [clinicalCase]);

  async function addImage(file: File) {
    const url = await image.upload(file);
    if (url) update({ imageUrl: url });
  }

  function onPaste(e: ClipboardEvent<HTMLFormElement>) {
    const file = pastedImage(e.clipboardData);
    if (!file || !canEdit) return;
    e.preventDefault();
    if (!imagesEnabled) return void toast.error("Envoi d'images indisponible : le stockage public n'est pas configuré.");
    void addImage(file);
  }

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if ((e.ctrlKey || e.metaKey) && (e.key === "Enter" || e.key.toLowerCase() === "s")) {
      e.preventDefault();
      save(e.key === "Enter" && !clinicalCase);
    }
  }

  /** `thenQuestion`: a new case goes straight to its first question. */
  function save(thenQuestion: boolean) {
    if (!canEdit || saving) return;
    if (!caseFieldsSchema.safeParse(values).success) {
      setShowErrors(true);
      return void toast.error("Vérifie les champs signalés.");
    }
    startSave(async () => {
      if (!clinicalCase) {
        const res = await createCaseAction({ faculty, examId: exam.id, values });
        if (!res.success) return void toast.error(res.error);
        toast.success(`Cas clinique ${number} créé.`);
        return router.push(thenQuestion ? `${caseHref(res.data.id)}/questions/new` : caseHref(res.data.id));
      }
      const expected = { statement: clinicalCase.statement, imageUrl: clinicalCase.imageUrl, imageAlt: clinicalCase.imageAlt };
      const res = await updateCaseAction({ faculty, id: clinicalCase.id, values, expected });
      if (!res.success) return void toast.error(res.error);
      if (res.data.ok) return void toast.success("Cas enregistré.");
      toast.error("Modifié par quelqu'un d'autre entre-temps.", {
        description: "Recharge pour voir sa version.",
        duration: Infinity,
        action: { label: "Recharger", onClick: () => router.refresh() },
      });
    });
  }

  function remove() {
    if (!clinicalCase) return;
    startSave(async () => {
      const res = await deleteCaseAction({ faculty, id: clinicalCase.id });
      if (!res.success) return void toast.error(res.error);
      toast.success("Cas clinique supprimé.");
      router.push(paths.exam);
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <nav aria-label="Fil d'Ariane" className="text-xs text-muted-foreground">
            <Link href={paths.exam} className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
              <ArrowLeft className="size-3" aria-hidden="true" /> {exam.adminLabel}
            </Link>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight">{clinicalCase ? `Cas clinique ${number}` : "Nouveau cas clinique"}</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {clinicalCase
              ? `${plural(clinicalCase.questions.length, "question")} · ${clinicalCase.published} publiée${clinicalCase.published > 1 ? "s" : ""} · ${plural(clinicalCase.drafts, "brouillon")}`
              : `Il sera le cas clinique ${number}, à la fin de l'examen (déplaçable ensuite).`}
          </p>
        </div>
        {clinicalCase && canEdit && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Plus d'actions sur le cas">
                <EllipsisVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-64">
              <DropdownMenuItem variant="destructive" disabled={clinicalCase.questions.length > 0} onSelect={() => setDeleting(true)}>
                <Trash2 /> Supprimer le cas
              </DropdownMenuItem>
              {clinicalCase.questions.length > 0 && (
                <p className="px-2 pb-1.5 text-xs text-muted-foreground">Sors ou supprime d&apos;abord ses {plural(clinicalCase.questions.length, "question")}.</p>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      {clinicalCase && !canEdit && (
        <Alert>
          <Lock aria-hidden="true" />
          <AlertDescription>
            Créé par {clinicalCase.createdByName ?? "un admin"} · lecture seule : tu ne peux modifier que tes propres cas cliniques.
          </AlertDescription>
        </Alert>
      )}

      <form
        aria-label="Cas clinique"
        className="grid gap-5 rounded-2xl border border-l-4 border-l-cas-clinique bg-card p-4 shadow-card sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        onPaste={onPaste}
        onKeyDown={onKeyDown}
      >
        <fieldset disabled={!canEdit} className="grid gap-5">
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="case-statement">Énoncé du cas</Label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {values.statement.length} / {CASE_STATEMENT_MAX}
              </span>
            </div>
            <Textarea
              id="case-statement"
              ref={statementRef}
              value={values.statement}
              maxLength={CASE_STATEMENT_MAX}
              aria-invalid={errors.statement ? true : undefined}
              placeholder="Un homme de 54 ans, tabagique, consulte pour une douleur thoracique…"
              onChange={(e) => update({ statement: e.target.value })}
              className="min-h-36"
            />
            {errors.statement ? (
              <p className="text-xs text-destructive">{errors.statement}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Retours à la ligne gardés · <span className="font-mono">**gras**</span> · <span className="font-mono">_italique_</span>
              </p>
            )}
          </div>
          <ImageField
            label="Image du cas"
            url={values.imageUrl ?? ""}
            alt={values.imageAlt ?? ""}
            defaultAlt={defaultImageAlt("case", number)}
            enabled={imagesEnabled}
            disabled={!canEdit}
            uploading={image.uploading}
            altError={errors.imageAlt}
            onFile={(file) => void addImage(file)}
            onAlt={(imageAlt) => update({ imageAlt })}
            onRemove={() => update({ imageUrl: "", imageAlt: "" })}
          />
        </fieldset>
        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {clinicalCase ? (
              <Button type="submit" loading={saving} disabled={!dirty || image.uploading}>
                Enregistrer
              </Button>
            ) : (
              <>
                <Button type="submit" variant="outline" disabled={saving || image.uploading}>
                  Créer le cas
                </Button>
                <Button type="button" loading={saving} disabled={image.uploading} onClick={() => save(true)}>
                  Créer et ajouter une question
                </Button>
              </>
            )}
          </div>
        )}
      </form>

      {clinicalCase && <CaseQuestions data={data} paths={paths} />}

      {clinicalCase && (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title="Supprimer le cas ?"
          description={<p>Le cas clinique {number} n&apos;a plus de question : il disparaît de l&apos;examen.</p>}
          confirmLabel="Supprimer"
          destructive
          pending={saving}
          onConfirm={remove}
        />
      )}
    </div>
  );
}

/** The case's questions in order, with "+ Question" and the moves inside the case. */
function CaseQuestions({ data, paths }: { data: CaseEditorData; paths: CasePaths }) {
  const ordering = useOrdering();
  const c = data.clinicalCase!;
  const caseItem = {
    kind: "case" as const,
    id: c.id,
    number: c.number,
    position: 0,
    excerpt: "",
    hasImage: c.imageUrl !== null,
    questions: c.questions,
    createdById: null,
    authorName: c.createdByName,
  };
  const newQuestion = `${paths.caseBase}${c.id}/questions/new`;

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle>Questions du cas</CardTitle>
        {data.canEdit && (
          <CardAction>
            <Button size="sm" asChild>
              <Link href={newQuestion}>
                <Plus aria-hidden="true" /> Question
              </Link>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-0 px-0">
        {c.published > 0 && c.drafts > 0 && (
          <div className="border-b px-4 py-2.5">
            <MixedCaseWarning />
          </div>
        )}
        {c.questions.length === 0 ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileQuestion aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>Aucune question dans ce cas</EmptyTitle>
              <EmptyDescription>Un cas sans question publiée n&apos;est pas proposé aux étudiants. Ajoute sa première question.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="divide-y" aria-label="Questions du cas" aria-busy={ordering.pending || undefined}>
            {c.questions.map((q, i) => (
              <QuestionRow
                key={q.id}
                q={q}
                number={q.number}
                href={`${paths.questionBase}${q.id}`}
                controls={
                  data.canEdit && (
                    <CaseQuestionControls ordering={ordering} caseItem={caseItem} questionId={q.id} name={`la question ${q.number}`} index={i} cases={[caseItem]} />
                  )
                }
              />
            ))}
          </ol>
        )}
      </CardContent>
      <MoveToPositionDialog target={ordering.target} pending={ordering.pending} onClose={ordering.closeTarget} onMove={ordering.moveTargetTo} />
    </Card>
  );
}
