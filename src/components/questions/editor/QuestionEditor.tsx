"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, EllipsisVertical, History, Lock, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { createQuestionAction, deleteQuestionAction, updateQuestionAction } from "@/actions/admin/questions";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { CoursePicker } from "@/components/questions/editor/CoursePicker";
import { EditorFooter } from "@/components/questions/editor/EditorFooter";
import { clearLocalDraft, localDraftKey, readLocalDraft, writeLocalDraft } from "@/components/questions/editor/local-draft";
import { OptionsField } from "@/components/questions/editor/OptionsField";
import { StudentPreview } from "@/components/questions/editor/StudentPreview";
import { useSimilarQuestions } from "@/components/questions/editor/use-similar-questions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  addOption,
  applyPastedOptions,
  convertType,
  emptyForm,
  keepOnlyCorrect,
  optionIssues,
  QUESTION_TYPES,
  removeOption,
  sameForm,
  splitPastedOptions,
  STATEMENT_MAX,
  toggleCorrect,
  type EditorQuestionType,
  type QuestionFormValues,
} from "@/lib/admin/question-form";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { questionFieldsSchema, questionFormErrors } from "@/lib/validations/admin/question";
import type { EditorCourse, QuestionEditorData, SaveQuestionResult } from "@/types/admin-questions";

export interface EditorPaths {
  /** The exam page. */
  exam: string;
  /** A new question in this exam. */
  newQuestion: string;
  /** Prefix of a question's editor: `${questionBase}${id}`. */
  questionBase: string;
}

interface QuestionEditorProps {
  data: QuestionEditorData;
  /** Slug of the URL's faculty (every action is scoped to it). */
  faculty: string;
  paths: EditorPaths;
}

const LETTER_CODES = ["KeyA", "KeyB", "KeyC", "KeyD", "KeyE"];

function subscribeNever() {
  return () => {};
}

/**
 * The editor renders in the browser only: its first state may come from the local draft
 * (localStorage), which the server can't see.
 */
export function QuestionEditorClient(props: QuestionEditorProps) {
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  if (!hydrated) return <QuestionEditorSkeleton />;
  return <QuestionEditor {...props} />;
}

export function QuestionEditorSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;éditeur…</span>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className="h-3 w-56" />
        <Skeleton className="h-8 w-72" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]" aria-hidden="true">
        <Skeleton className="h-[32rem] rounded-2xl" />
        <Skeleton className="hidden h-96 rounded-2xl xl:block" />
      </div>
    </div>
  );
}

type Pending = { next: boolean; answers: number };

function QuestionEditor({ data, faculty, paths }: QuestionEditorProps) {
  const { exam, question, canEdit, canPublish } = data;
  const router = useRouter();
  const draftKey = localDraftKey(exam.id, question?.id ?? null);
  const base = question?.updatedAt ?? null;
  const initial = useMemo(() => question?.values ?? emptyForm(), [question]);

  const [values, setValues] = useState<QuestionFormValues>(() => readLocalDraft(draftKey, base) ?? initial);
  const [restored, setRestored] = useState(() => !sameForm(values, initial));
  const [courses, setCourses] = useState<EditorCourse[]>(data.courses);
  const [showErrors, setShowErrors] = useState(false);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [choose, setChoose] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState<Pending | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, startSave] = useTransition();
  const [removing, startRemove] = useTransition();

  const statement = useRef<HTMLTextAreaElement>(null);
  const explanation = useRef<HTMLTextAreaElement>(null);
  const optionInputs = useRef<(HTMLTextAreaElement | null)[]>([]);

  const similar = useSimilarQuestions(faculty, exam.id, values.statement, question?.id);
  const questionHref = useCallback((id: string) => `${paths.questionBase}${id}`, [paths.questionBase]);

  // Local safety net: the form is written to this device shortly after each change
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (sameForm(values, initial)) clearLocalDraft(draftKey);
      else writeLocalDraft(draftKey, values, base);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [values, initial, draftKey, base]);

  useEffect(() => {
    statement.current?.focus();
  }, []);

  const errors = showErrors ? questionFormErrors(values) : {};
  const issues = showErrors ? optionIssues(values.type, values.options) : [];
  const course = courses.find((c) => c.id === values.courseId);
  const number = question?.number ?? exam.questionsCount + 1;
  const total = question ? exam.questionsCount : exam.questionsCount + 1;

  const update = (patch: Partial<QuestionFormValues>) => setValues((v) => ({ ...v, ...patch }));

  function changeType(to: EditorQuestionType) {
    const result = convertType(values, to);
    if (result.choose) setChoose(result.choose);
    else setValues(result.values);
  }

  function pasteMany(index: number, text: string): boolean {
    const parts = splitPastedOptions(text);
    if (!parts) return false;
    setValues((v) => applyPastedOptions(v, index, parts));
    toast.success(`${parts.length} propositions collées.`);
    return true;
  }

  function addAndFocus() {
    const at = values.options.length;
    setValues((v) => addOption(v));
    window.requestAnimationFrame(() => optionInputs.current[at]?.focus());
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save(true);
    } else if (e.key.toLowerCase() === "s" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save(false);
    } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const letter = LETTER_CODES.indexOf(e.code);
      if (letter >= 0 && values.type !== "QROC" && letter < values.options.length) {
        e.preventDefault();
        setValues((v) => toggleCorrect(v, letter));
      } else if (e.key === "ArrowDown" && values.type !== "QROC") {
        e.preventDefault();
        addAndFocus();
      }
    }
  }

  function afterSaved(result: Extract<SaveQuestionResult, { ok: true }>, next: boolean) {
    clearLocalDraft(draftKey);
    setRestored(false);
    if (question) {
      toast.success(result.published && !result.wasPublished ? "Question publiée." : "Question enregistrée.");
      // Same question: the page refreshes with the new version (the editor remounts on it)
      if (next) router.push(question.nextQuestionId ? questionHref(question.nextQuestionId) : paths.newQuestion);
      return;
    }
    toast.success(result.published ? `Question ${number} publiée.` : `Question ${number} enregistrée.`);
    if (!next) return router.push(questionHref(result.id));
    // Fast entry: same type, course and status; focus back on the statement
    setValues(emptyForm({ type: values.type, courseId: values.courseId, status: values.status }));
    setShowErrors(false);
    window.requestAnimationFrame(() => statement.current?.focus());
  }

  function save(next: boolean, confirmCorrection = false) {
    if (!canEdit || saving) return;
    if (!questionFieldsSchema.safeParse(values).success) {
      setShowErrors(true);
      toast.error("Vérifie les champs signalés.");
      return;
    }
    startSave(async () => {
      const res = question
        ? await updateQuestionAction({ faculty, id: question.id, values, expectedUpdatedAt: question.updatedAt, confirmCorrection })
        : await createQuestionAction({ faculty, examId: exam.id, values });
      if (!res.success) return void toast.error(res.error);
      const result = res.data;
      if (result.ok) return afterSaved(result, next);
      if (result.reason === "confirm-correction") return setConfirm({ next, answers: result.answers });
      toast.error("Modifiée par quelqu'un d'autre entre-temps.", {
        description: "Recharge pour voir sa version (ta saisie reste sur cet appareil jusqu'au rechargement).",
        duration: Infinity,
        action: {
          label: "Recharger",
          onClick: () => {
            clearLocalDraft(draftKey);
            router.refresh();
          },
        },
      });
    });
  }

  function remove() {
    if (!question) return;
    startRemove(async () => {
      const res = await deleteQuestionAction({ faculty, id: question.id });
      if (!res.success) return void toast.error(res.error);
      clearLocalDraft(draftKey);
      toast.success("Question supprimée.");
      router.push(paths.exam);
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-5" onKeyDown={onKeyDown}>
      <EditorHeader data={data} number={number} paths={paths} onDelete={() => setDeleting(true)} />

      {restored && (
        <Alert>
          <History aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-x-3">
            Brouillon local restauré
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => {
                setValues(initial);
                setRestored(false);
                clearLocalDraft(draftKey);
              }}
            >
              Ignorer
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {!canEdit && question && (
        <Alert>
          <Lock aria-hidden="true" />
          <AlertDescription>
            Créée par {question.createdByName ?? "un autre membre"} : tu ne peux modifier que tes propres questions.
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as "edit" | "preview")} className="xl:hidden">
        <TabsList>
          <TabsTrigger value="edit">Modifier</TabsTrigger>
          <TabsTrigger value="preview">Aperçu</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <form
          className={cn("grid gap-5 rounded-2xl border bg-card p-4 shadow-card sm:p-6", tab === "preview" && "hidden xl:grid")}
          onSubmit={(e) => {
            e.preventDefault();
            save(false);
          }}
          aria-label="Question"
        >
          <fieldset disabled={!canEdit} className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
              <div className="grid gap-1.5">
                <Label id="question-type">Type</Label>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={values.type}
                  onValueChange={(v) => v && changeType(v as EditorQuestionType)}
                  aria-labelledby="question-type"
                >
                  {QUESTION_TYPES.map((t) => (
                    <ToggleGroupItem key={t} value={t} className={cn("px-4", values.type === t && TYPE_FILTER_META[t].text)}>
                      {t}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="question-course">Cours</Label>
                <CoursePicker
                  id="question-course"
                  faculty={faculty}
                  moduleId={exam.moduleId}
                  moduleName={exam.moduleName}
                  courses={courses}
                  value={values.courseId}
                  invalid={!!errors.courseId}
                  disabled={!canEdit}
                  canCreate={data.canCreateCourse}
                  onChange={(courseId) => update({ courseId })}
                  onCreated={(c) => setCourses((list) => [...list, c])}
                />
                {errors.courseId && <p className="text-xs text-destructive">{errors.courseId}</p>}
              </div>
            </div>

            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <Label htmlFor="question-statement">Énoncé</Label>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {values.statement.length} / {STATEMENT_MAX}
                </span>
              </div>
              <Textarea
                id="question-statement"
                ref={statement}
                value={values.statement}
                maxLength={STATEMENT_MAX}
                aria-invalid={errors.statement ? true : undefined}
                placeholder="Concernant l'insuffisance cardiaque gauche :"
                onChange={(e) => update({ statement: e.target.value })}
                className="min-h-24"
              />
              {errors.statement ? (
                <p className="text-xs text-destructive">{errors.statement}</p>
              ) : (
                <FormatHint />
              )}
            </div>

            {values.type === "QROC" ? (
              <div className="grid gap-1.5">
                <Label htmlFor="question-answer">Réponse modèle</Label>
                <Textarea
                  id="question-answer"
                  value={values.answerText}
                  aria-invalid={errors.answerText ? true : undefined}
                  placeholder="La réponse attendue, que l'étudiant compare à la sienne"
                  onChange={(e) => update({ answerText: e.target.value })}
                />
                {errors.answerText && <p className="text-xs text-destructive">{errors.answerText}</p>}
              </div>
            ) : (
              <OptionsField
                options={values.options}
                single={values.type === "QCS"}
                issues={issues}
                inputs={optionInputs}
                disabled={!canEdit}
                onText={(i, text) => setValues((v) => ({ ...v, options: v.options.map((o, k) => (k === i ? { ...o, text } : o)) }))}
                onToggle={(i) => setValues((v) => toggleCorrect(v, i))}
                onRemove={(i) => setValues((v) => removeOption(v, i))}
                onAdd={addAndFocus}
                onPasteMany={pasteMany}
                onLeave={() => explanation.current?.focus()}
              />
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="question-explanation">
                Explication <span className="font-normal text-muted-foreground">(facultatif)</span>
              </Label>
              <Textarea
                id="question-explanation"
                ref={explanation}
                value={values.explanation}
                placeholder="Pourquoi ces réponses sont justes (ou fausses)"
                onChange={(e) => update({ explanation: e.target.value })}
              />
              {errors.explanation && <p className="text-xs text-destructive">{errors.explanation}</p>}
            </div>
          </fieldset>
        </form>

        <aside className={cn("xl:sticky xl:top-20", tab === "edit" && "hidden xl:block")}>
          <StudentPreview values={values} number={number} total={total} courseName={course?.name ?? "Cours"} examLabel={exam.studentLabel} />
        </aside>
      </div>

      <EditorFooter
        similar={similar}
        questionHref={questionHref}
        status={values.status}
        canPublish={canPublish}
        canEdit={canEdit}
        savedStatus={question?.status ?? null}
        answersCount={question?.answersCount ?? 0}
        pending={saving}
        nextLabel={question && !question.nextQuestionId ? "Enregistrer et nouvelle" : "Enregistrer et suivante"}
        onStatus={(status) => update({ status })}
        onSave={() => save(false)}
        onSaveNext={() => save(true)}
      />

      <ChooseCorrectDialog
        labels={choose}
        onCancel={() => setChoose(null)}
        onChoose={(label) => {
          setValues((v) => keepOnlyCorrect(convertType(v, "QCS").values, label));
          setChoose(null);
        }}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Changer la correction ?"
        description={
          <>
            <p>{plural(confirm?.answers ?? 0, "réponse")} d&apos;étudiants existent déjà pour cette question.</p>
            <p>Elles gardent leur note ; seules les nouvelles réponses seront corrigées avec la nouvelle correction.</p>
          </>
        }
        confirmLabel="Changer la correction"
        pending={saving}
        onConfirm={() => {
          const next = confirm?.next ?? false;
          setConfirm(null);
          save(next, true);
        }}
      />
      {question && (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title="Supprimer la question ?"
          description={
            <>
              <p>Elle ne sera plus proposée aux étudiants ni dans les nouvelles sessions.</p>
              {question.sessionsCount > 0 && <p>Elle reste visible dans {plural(question.sessionsCount, "session")} déjà créée{question.sessionsCount > 1 ? "s" : ""}.</p>}
            </>
          }
          confirmLabel="Supprimer"
          destructive
          pending={removing}
          onConfirm={remove}
        />
      )}
    </div>
  );
}

function FormatHint() {
  return (
    <p className="text-xs text-muted-foreground">
      Retours à la ligne gardés · <span className="font-mono">**gras**</span> · <span className="font-mono">_italique_</span>
    </p>
  );
}

function EditorHeader({ data, number, paths, onDelete }: { data: QuestionEditorData; number: number; paths: EditorPaths; onDelete: () => void }) {
  const { exam, question } = data;
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="grid min-w-0 gap-1">
        <nav aria-label="Fil d'Ariane" className="text-xs text-muted-foreground">
          <Link href={paths.exam} className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
            <ArrowLeft className="size-3" aria-hidden="true" /> {exam.adminLabel}
          </Link>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight">
          {question ? `Question ${number}` : "Nouvelle question"}
          {question?.caseNumber && <span className="text-muted-foreground"> · Cas clinique {question.caseNumber}</span>}
        </h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          Question {number} · {plural(exam.questionsCount, "question")} dans l&apos;examen · {exam.studyYearName}
        </p>
      </div>
      {question && data.canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Plus d'actions sur la question">
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 /> Supprimer
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </header>
  );
}

/** QCM → QCS with several correct options: which one stays correct? */
function ChooseCorrectDialog({ labels, onCancel, onChoose }: { labels: string[] | null; onCancel: () => void; onChoose: (label: string) => void }) {
  return (
    <AlertDialog open={labels !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Une QCS a une seule bonne réponse</AlertDialogTitle>
          <AlertDialogDescription>
            {labels?.join(", ")} sont cochées justes. Laquelle garder ?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-wrap gap-2">
          {labels?.map((label) => (
            <Button key={label} variant="outline" onClick={() => onChoose(label)}>
              Garder {label}
            </Button>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Rester en QCM</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
