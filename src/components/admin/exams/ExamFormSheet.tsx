"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CopyX } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { createExamAction, findExamAction, updateExamAction } from "@/actions/admin/exams";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { examYearBounds } from "@/lib/admin/exams";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { PERIOD_LABELS, PERIOD_ORDER, type ExamPeriod } from "@/lib/sessions/exams";
import { SOURCE_KIND_LABELS, SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";
import { examFieldsSchema, examKeySchema, type ExamFields } from "@/lib/validations/admin/exams";
import type { AdminExamRow, ExamFormOptions } from "@/types/admin-exams";

/** What the sheet opens with: an exam to edit, or a new one (possibly pre-filled from the coverage grid). */
export type ExamSheetTarget =
  | { mode: "edit"; exam: AdminExamRow }
  | { mode: "create"; prefill?: Partial<ExamFields> & { facultyYearId?: string } };

interface ExamFormSheetProps {
  target: ExamSheetTarget;
  options: ExamFormOptions;
  onClose: () => void;
  /** After a create: called with the new exam instead of opening its page (import, step ①). */
  onCreated?: (id: string) => void;
}

interface FormValues {
  facultyYearId: string;
  moduleId: string;
  kind: SourceKind | "";
  examYear: string;
  period: ExamPeriod | "";
  isFreeSample: boolean;
}

function initialValues(target: ExamSheetTarget, options: ExamFormOptions): FormValues {
  if (target.mode === "edit") {
    const e = target.exam;
    return {
      facultyYearId: e.facultyYearId,
      moduleId: e.moduleId,
      kind: e.kind,
      examYear: String(e.examYear),
      period: e.period,
      isFreeSample: e.isFreeSample,
    };
  }
  const p = target.prefill ?? {};
  const moduleYear = options.modules.find((m) => m.id === p.moduleId)?.facultyYearId;
  return {
    facultyYearId: p.facultyYearId ?? moduleYear ?? "",
    moduleId: p.moduleId ?? "",
    kind: p.kind ?? "EXTERNAT",
    examYear: p.examYear ? String(p.examYear) : "",
    period: p.period ?? "",
    isFreeSample: p.isFreeSample ?? false,
  };
}

/** Questions, cases (soft-deleted questions included) fix the module: their courses belong to it. */
function moduleLocked(target: ExamSheetTarget): boolean {
  if (target.mode !== "edit") return false;
  const e = target.exam;
  return e.published + e.deleted + e.cases > 0;
}

export function ExamFormSheet({ target, options, onClose, onCreated }: ExamFormSheetProps) {
  const router = useRouter();
  const editing = target.mode === "edit" ? target.exam : null;
  const [initial] = useState(() => initialValues(target, options));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [duplicate, setDuplicate] = useState<{ key: string; id: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(true);
  const locked = moduleLocked(target);
  const bounds = examYearBounds(new Date());
  const dirty = (Object.keys(initial) as (keyof FormValues)[]).some((k) => values[k] !== initial[k]);
  const yearModules = options.modules.filter((m) => m.facultyYearId === values.facultyYearId);
  const { area, slug: faculty, path } = useWorkPaths();

  // Live unique check once module, kind, year and period are all set
  const key = examKeySchema.safeParse(values);
  const keyString = key.success ? JSON.stringify(key.data) : "";
  const debouncedKey = useDebouncedValue(keyString, 300);
  useEffect(() => {
    if (!debouncedKey) return;
    let stale = false;
    findExamAction({ ...JSON.parse(debouncedKey), exceptId: editing?.id, faculty }).then((result) => {
      if (stale || !result.success) return;
      setDuplicate(result.data.existingId ? { key: debouncedKey, id: result.data.existingId } : null);
    });
    return () => {
      stale = true;
    };
  }, [debouncedKey, editing?.id, faculty]);
  const shownDuplicate = duplicate && duplicate.key === keyString ? duplicate.id : null;

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [field]: value, ...(field === "facultyYearId" && value !== v.facultyYearId ? { moduleId: "" } : {}) }));
  }

  function close() {
    setOpen(false);
    onClose();
  }

  function submit() {
    if (shownDuplicate) return void toast.error("Cet examen existe déjà.");
    const parsed = examFieldsSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    setErrors({});
    startTransition(async () => {
      const result = editing
        ? await updateExamAction({ faculty, id: editing.id, values: parsed.data, expected: expectedOf(editing) })
        : await createExamAction({ ...parsed.data, faculty });
      if (!result.success) {
        setErrors(result.fieldErrors ?? {});
        return void toast.error(result.error);
      }
      if (!result.data.ok) {
        setDuplicate({ key: keyString, id: result.data.existingId });
        return void toast.error("Cet examen existe déjà.");
      }
      if (!editing && onCreated) {
        toast.success("Examen créé.");
        close();
        return onCreated(result.data.id);
      }
      toast.success(editing ? "Examen enregistré." : "Examen créé. Tu peux y ajouter ses questions.");
      close();
      if (!editing) router.push(path(`/exams/${result.data.id}`));
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title={editing ? "Modifier l'examen" : "Nouvel examen"}
      description="Un examen = un module, un type, une année et une période."
      submitLabel={editing ? "Enregistrer" : "Créer l'examen"}
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field>
        <FieldLabel htmlFor="exam-year-of-study">Année d&apos;étude</FieldLabel>
        <Select value={values.facultyYearId} onValueChange={(v) => set("facultyYearId", v)} disabled={locked}>
          <SelectTrigger id="exam-year-of-study" className="w-full">
            <SelectValue placeholder="Choisir une année" />
          </SelectTrigger>
          <SelectContent>
            {options.years.map((y) => (
              <SelectItem key={y.id} value={y.id}>
                {y.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field data-invalid={errors.moduleId ? true : undefined}>
        <FieldLabel htmlFor="exam-module">Module</FieldLabel>
        <Select value={values.moduleId} onValueChange={(v) => set("moduleId", v)} disabled={locked || !values.facultyYearId}>
          <SelectTrigger id="exam-module" className="w-full">
            <SelectValue placeholder={values.facultyYearId ? "Choisir un module" : "Choisis d'abord l'année"} />
          </SelectTrigger>
          <SelectContent>
            {yearModules.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {locked && <FieldDescription>Le module ne peut plus changer : l&apos;examen a déjà des questions.</FieldDescription>}
        {values.facultyYearId && yearModules.length === 0 && (
          <FieldDescription>
            Cette année n&apos;a aucun module. {area === "admin" ? "Crée-le dans Structure › Modules et cours." : "Un admin doit d'abord le créer."}
          </FieldDescription>
        )}
        <FieldError>{errors.moduleId?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.kind ? true : undefined}>
        <FieldLabel htmlFor="exam-kind">Type d&apos;examen</FieldLabel>
        <Select value={values.kind} onValueChange={(v) => set("kind", v as SourceKind)}>
          <SelectTrigger id="exam-kind" className="w-full">
            <SelectValue placeholder="Choisir un type" />
          </SelectTrigger>
          <SelectContent>
            {SOURCE_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {SOURCE_KIND_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError>{errors.kind?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.examYear ? true : undefined}>
        <FieldLabel htmlFor="exam-exam-year">Année de l&apos;examen</FieldLabel>
        <Input
          id="exam-exam-year"
          inputMode="numeric"
          maxLength={4}
          className="w-28 tabular-nums"
          placeholder={String(bounds.max - 1)}
          value={values.examYear}
          onChange={(e) => set("examYear", e.target.value.replace(/[^\d]/g, ""))}
        />
        <FieldDescription>
          De {bounds.min} à {bounds.max}.
        </FieldDescription>
        <FieldError>{errors.examYear?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.period ? true : undefined}>
        <FieldLabel>Période</FieldLabel>
        <RadioGroup
          value={values.period}
          onValueChange={(p) => set("period", p as ExamPeriod)}
          aria-label="Période"
          className="grid grid-cols-4 gap-2"
        >
          {PERIOD_ORDER.map((p) => (
            <Label
              key={p}
              htmlFor={`period-${p}`}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 py-2 text-center font-normal has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/6"
            >
              <RadioGroupItem value={p} id={`period-${p}`} className="sr-only" />
              {PERIOD_LABELS[p]}
            </Label>
          ))}
        </RadioGroup>
        <FieldError>{errors.period?.[0]}</FieldError>
      </Field>

      {shownDuplicate && (
        <Alert className="border-warning/40 bg-warning-soft/60">
          <CopyX className="text-warning" aria-hidden="true" />
          <AlertTitle>Cet examen existe déjà</AlertTitle>
          <AlertDescription>
            <Link href={path(`/exams/${shownDuplicate}`)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Ouvrir l&apos;examen existant <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {/* Gives the exam away: admin panel only (the service ignores a sub admin's value) */}
      {area === "admin" && (
        <Field orientation="horizontal" className="rounded-lg border px-3 py-3">
          <FieldContent>
            <FieldLabel htmlFor="exam-free">Échantillon gratuit</FieldLabel>
            <FieldDescription>Lisible par tout étudiant connecté, sans abonnement.</FieldDescription>
          </FieldContent>
          <Switch id="exam-free" checked={values.isFreeSample} onCheckedChange={(v) => set("isFreeSample", v)} />
        </Field>
      )}
    </FormSheet>
  );
}

function expectedOf(exam: AdminExamRow): ExamFields {
  return {
    moduleId: exam.moduleId,
    kind: exam.kind,
    examYear: exam.examYear,
    period: exam.period,
    isFreeSample: exam.isFreeSample,
  };
}
