"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, EllipsisVertical, History, Lock, MessageSquareWarning, Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import { deleteCaseAction } from "@/actions/admin/cases";
import { createQuestionAction, deleteQuestionAction, updateQuestionAction } from "@/actions/admin/questions";
import { MixedCaseWarning } from "@/components/admin/cases/MixedCaseWarning";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { CoursePicker } from "@/components/questions/editor/CoursePicker";
import { EditorFooter } from "@/components/questions/editor/EditorFooter";
import { ImageField } from "@/components/questions/editor/ImageField";
import { clearLocalDraft, localDraftKey, readLocalDraft, writeLocalDraft } from "@/components/questions/editor/local-draft";
import { OptionsField } from "@/components/questions/editor/OptionsField";
import { StudentPreview } from "@/components/questions/editor/StudentPreview";
import { StaffCommentsCard } from "@/components/admin/comments/StaffCommentsCard";
import { pastedImage, useImageUpload } from "@/components/questions/editor/use-image-upload";
import { useSimilarQuestions } from "@/components/questions/editor/use-similar-questions";
import { ClinicalCaseCard } from "@/components/sessions/player/ClinicalCaseCard";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { defaultImageAlt } from "@/lib/admin/content-image";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { plural } from "@/lib/format";
import type { CaseInfo } from "@/lib/sessions/map";
import { cn } from "@/lib/utils";
import { questionFieldsSchema, questionFormErrors } from "@/lib/validations/admin/question";
import type { EditorCase } from "@/types/admin-cases";
import type { EditorCourse, QuestionEditorData, SaveQuestionResult } from "@/types/admin-questions";

export interface EditorPaths {
  /** The exam page. */
  exam: string;
  /** A new question in this exam (in the case, for a case question). */
  newQuestion: string;
  /** Prefix of a question's editor: `${questionBase}${id}`. */
  questionBase: string;
  /** The case page, for a case question. */
  clinicalCase?: string;
  /** Where the editor was opened from (the review queue): first in the breadcrumb, and where a save returns. */
  back?: { href: string; label: string };
}

interface QuestionEditorProps {
  data: QuestionEditorData;
  /** Slug of the URL's faculty (every action is scoped to it). */
  faculty: string;
  paths: EditorPaths;
  /** Public storage configured: images can be uploaded. */
  imagesEnabled: boolean;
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
  // Someone else's question (sub admins): looked at, never edited (no form, no local draft)
  if (!props.data.canEdit && props.data.question) return <ReadOnlyQuestion data={props.data} paths={props.paths} />;
  return <QuestionEditor {...props} />;
}

/** Another author's question: the student preview with the correction, so it isn't typed twice. */
function ReadOnlyQuestion({ data, paths }: { data: QuestionEditorData; paths: EditorPaths }) {
  const question = data.question!;
  const { clinicalCase } = data;
  const caseInfo = clinicalCase ? caseInfoOf(clinicalCase, question.numberInCase) : null;
  const course = data.courses.find((c) => c.id === question.values.courseId);
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5">
      <EditorHeader data={data} number={question.number} paths={paths} onDelete={() => {}} />
      <Alert>
        <Lock aria-hidden="true" />
        <AlertDescription>
          Créée par {question.createdByName ?? "un autre membre"} · lecture seule : tu ne peux modifier que tes propres questions.
        </AlertDescription>
      </Alert>
      <StudentPreview
        values={question.values}
        number={question.number}
        total={data.exam.questionsCount}
        courseName={course?.name ?? "Cours"}
        examLabel={data.exam.studentLabel}
        clinicalCase={clinicalCase && caseInfo ? { ...clinicalCase, info: caseInfo } : null}
      />
    </div>
  );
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

type Pending = { next: boolean; answers: number; send: boolean };

function QuestionEditor({ data, faculty, paths, imagesEnabled }: QuestionEditorProps) {
  const { exam, question, canEdit, canPublish, clinicalCase } = data;
  const router = useRouter();
  // A new question of a case keeps its own local draft (not the exam's new standalone one)
  const draftKey = localDraftKey(exam.id, question?.id ?? (clinicalCase ? `new-in-${clinicalCase.id}` : null));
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
  // The case's last question: "Supprimer aussi le cas ?" is asked before anything is deleted,
  // because the action's refresh would re-render this page as a 404 under the dialog.
  const [askCase, setAskCase] = useState(false);
  const lastInCase = question !== null && clinicalCase !== null && clinicalCase.questionsCount === 1;
  const [saving, startSave] = useTransition();
  const [removing, startRemove] = useTransition();
  const image = useImageUpload(faculty);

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
  const number = question?.number ?? clinicalCase?.nextNumber ?? exam.questionsCount + 1;
  const total = question ? exam.questionsCount : exam.questionsCount + 1;
  const caseInfo = clinicalCase ? caseInfoOf(clinicalCase, question?.numberInCase ?? null) : null;

  const update = (patch: Partial<QuestionFormValues>) => setValues((v) => ({ ...v, ...patch }));

  async function addImage(file: File) {
    const url = await image.upload(file);
    if (url) update({ imageUrl: url });
  }

  /** Ctrl + V of a screenshot anywhere in the form adds it as the question's image. */
  function onPaste(e: ClipboardEvent<HTMLDivElement>) {
    const file = pastedImage(e.clipboardData);
    if (!file || !canEdit) return;
    e.preventDefault();
    if (!imagesEnabled) return void toast.error("Envoi d'images indisponible : le stockage public n'est pas configuré.");
    void addImage(file);
  }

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

  function savedMessage(result: Extract<SaveQuestionResult, { ok: true }>, sent: boolean): string {
    if (result.published && !result.wasPublished) return question ? "Question publiée." : `Question ${number} publiée.`;
    // A sent-back draft answered: it goes back to the admin
    if (result.wasSentBack && !result.published) return "Corrigée · elle retourne dans la file de relecture.";
    if (sent && result.ready) return question ? "Question envoyée en relecture." : `Question ${number} envoyée en relecture.`;
    return question ? "Question enregistrée." : `Question ${number} enregistrée.`;
  }

  function afterSaved(result: Extract<SaveQuestionResult, { ok: true }>, next: boolean, sent: boolean) {
    clearLocalDraft(draftKey);
    setRestored(false);
    toast.success(savedMessage(result, sent));
    if (question) {
      // Same question: the page refreshes with the new version (the editor remounts on it)
      if (next) router.push(question.nextQuestionId ? questionHref(question.nextQuestionId) : paths.newQuestion);
      // Opened from a list (review queue, "Mes questions"): back to it
      else if (paths.back) router.push(paths.back.href);
      return;
    }
    if (!next) return router.push(questionHref(result.id));
    // Fast entry: same type, course and status; focus back on the statement
    setValues(emptyForm({ type: values.type, courseId: values.courseId, status: values.status }));
    setShowErrors(false);
    window.requestAnimationFrame(() => statement.current?.focus());
  }

  /** `send`: "Enregistrer et envoyer en relecture" (sub admins' drafts reach the admin queue then). */
  function save(next: boolean, confirmCorrection = false, send = false) {
    if (!canEdit || saving) return;
    if (!questionFieldsSchema.safeParse(values).success) {
      setShowErrors(true);
      toast.error("Vérifie les champs signalés.");
      return;
    }
    startSave(async () => {
      const res = question
        ? await updateQuestionAction({ faculty, id: question.id, values, expectedUpdatedAt: question.updatedAt, confirmCorrection, sendToReview: send })
        : await createQuestionAction({ faculty, examId: exam.id, caseId: clinicalCase?.id, values, sendToReview: send });
      if (!res.success) return void toast.error(res.error);
      const result = res.data;
      if (result.ok) return afterSaved(result, next, send);
      if (result.reason === "confirm-correction") return setConfirm({ next, answers: result.answers, send });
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

  /** One transition ending with a navigation, so the deleted question's page is never shown. */
  function remove(alsoCase: boolean) {
    if (!question) return;
    startRemove(async () => {
      const res = await deleteQuestionAction({ faculty, id: question.id });
      if (!res.success) return void toast.error(res.error);
      clearLocalDraft(draftKey);
      // The server decides whether the case is empty now (another question may have been added meanwhile)
      if (alsoCase && res.data.emptiedCaseId) {
        const deleted = await deleteCaseAction({ faculty, id: res.data.emptiedCaseId });
        if (!deleted.success) {
          toast.error(deleted.error);
          return router.push(paths.clinicalCase ?? paths.exam);
        }
        toast.success("Question et cas clinique supprimés.");
        return router.push(paths.exam);
      }
      toast.success("Question supprimée.");
      router.push(paths.clinicalCase ?? paths.exam);
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-5" onKeyDown={onKeyDown} onPaste={onPaste}>
      <EditorHeader data={data} number={number} paths={paths} onDelete={() => setDeleting(true)} />

      {clinicalCase && caseInfo && (
        <div className="grid gap-2">
          <ClinicalCaseCard
            statement={clinicalCase.statement}
            imageUrl={clinicalCase.imageUrl}
            imageAlt={clinicalCase.imageAlt}
            info={caseInfo}
            textClass="text-sm"
          />
          {clinicalCase.mixed && <MixedCaseWarning />}
        </div>
      )}

      {question?.sentBack && <SentBackBanner sentBack={question.sentBack} />}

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

            <ImageField
              label="Image"
              url={values.imageUrl}
              alt={values.imageAlt}
              defaultAlt={defaultImageAlt("question", number)}
              enabled={imagesEnabled}
              disabled={!canEdit}
              uploading={image.uploading}
              altError={errors.imageAlt}
              onFile={(file) => void addImage(file)}
              onAlt={(imageAlt) => update({ imageAlt })}
              onRemove={() => update({ imageUrl: "", imageAlt: "" })}
            />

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

        <aside className={cn("grid gap-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto", tab === "edit" && "hidden xl:grid")}>
          <StudentPreview
            values={values}
            number={number}
            total={total}
            courseName={course?.name ?? "Cours"}
            examLabel={exam.studentLabel}
            clinicalCase={clinicalCase && caseInfo ? { ...clinicalCase, info: caseInfo } : null}
          />
          {question && (question.status === "PUBLISHED" || question.comments.total > 0) && <StaffCommentsCard summary={question.comments} />}
        </aside>
      </div>

      <EditorFooter
        similar={similar}
        questionHref={questionHref}
        status={values.status}
        canPublish={canPublish}
        canEdit={canEdit}
        savedStatus={question?.status ?? null}
        ready={question?.ready ?? false}
        sentBack={question?.sentBack != null}
        answersCount={question?.answersCount ?? 0}
        pending={saving}
        nextLabel={question && !question.nextQuestionId ? "Enregistrer et nouvelle" : "Enregistrer et suivante"}
        onStatus={(status) => update({ status })}
        onSave={() => save(false)}
        onSaveNext={() => save(true)}
        onSaveSend={() => save(false, false, true)}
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
          const send = confirm?.send ?? false;
          setConfirm(null);
          save(next, true, send);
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
          onConfirm={() => {
            if (!lastInCase) return remove(false);
            setDeleting(false);
            setAskCase(true);
          }}
        />
      )}
      <AlertDialog open={askCase} onOpenChange={(open) => !open && !removing && setAskCase(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer aussi le cas ?</AlertDialogTitle>
            <AlertDialogDescription>
              C&apos;est la dernière question du cas clinique {clinicalCase?.number}. Un cas sans question n&apos;est jamais proposé aux étudiants.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="ghost" disabled={removing} onClick={() => setAskCase(false)}>
              Annuler
            </Button>
            <Button variant="outline" disabled={removing} onClick={() => remove(false)}>
              Garder le cas
            </Button>
            <Button variant="destructive" loading={removing} onClick={() => remove(true)}>
              Supprimer le cas
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** "Renvoyée par Sara K. il y a 2 j : « … »": saving answers it (the comment is cleared). */
function SentBackBanner({ sentBack }: { sentBack: NonNullable<NonNullable<QuestionEditorData["question"]>["sentBack"]> }) {
  // The editor renders in the browser only: the clock is read once, at mount
  const [now] = useState(() => Date.now());
  return (
    <Alert variant="destructive" className="border-wrong/30 bg-wrong/5">
      <MessageSquareWarning aria-hidden="true" />
      <AlertTitle className="flex flex-wrap items-center gap-x-1.5 font-normal text-foreground">
        Renvoyée par <span className="font-semibold">{sentBack.byName ?? "un admin"}</span>
        {sentBack.at && <RelativeTime iso={sentBack.at} now={now} />}
      </AlertTitle>
      <AlertDescription className="text-foreground">
        <blockquote className="whitespace-pre-line">« {sentBack.note} »</blockquote>
        <p className="text-xs text-muted-foreground">Corrige la question puis enregistre : elle retournera dans la file de relecture.</p>
      </AlertDescription>
    </Alert>
  );
}

/** Where the question sits in its case (a new question goes at the end). */
function caseInfoOf(c: EditorCase, numberInCase: number | null): CaseInfo {
  const total = numberInCase ? c.questionsCount : c.questionsCount + 1;
  const index = numberInCase ?? total;
  return { caseNumber: c.number, index, total, first: true, last: index === total };
}

function FormatHint() {
  return (
    <p className="text-xs text-muted-foreground">
      Retours à la ligne gardés · <span className="font-mono">**gras**</span> · <span className="font-mono">_italique_</span>
    </p>
  );
}

function EditorHeader({ data, number, paths, onDelete }: { data: QuestionEditorData; number: number; paths: EditorPaths; onDelete: () => void }) {
  const { exam, question, clinicalCase } = data;
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="grid min-w-0 gap-1">
        <nav aria-label="Fil d'Ariane" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          {paths.back && (
            <>
              <Link href={paths.back.href} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <ArrowLeft className="size-3" aria-hidden="true" /> {paths.back.label}
              </Link>
              <span aria-hidden="true">·</span>
            </>
          )}
          <Link href={paths.exam} className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
            <ArrowLeft className="size-3" aria-hidden="true" /> {exam.adminLabel}
          </Link>
          {clinicalCase && paths.clinicalCase && (
            <>
              <span aria-hidden="true">›</span>
              <Link href={paths.clinicalCase} className="hover:text-foreground hover:underline">
                Cas clinique {clinicalCase.number}
              </Link>
            </>
          )}
        </nav>
        <h1 className="text-2xl font-bold tracking-tight">
          {question ? `Question ${number}` : "Nouvelle question"}
          {clinicalCase && <span className="text-muted-foreground"> · Cas clinique {clinicalCase.number}</span>}
        </h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          Question {number}
          {clinicalCase && ` · ${question?.numberInCase ?? clinicalCase.questionsCount + 1}ᵉ du cas`} · {plural(exam.questionsCount, "question")}{" "}
          dans l&apos;examen · {exam.studyYearName}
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
