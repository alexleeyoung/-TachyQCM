"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { generateCodesAction } from "@/actions/admin/codes";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { batchPath, labelKey, suggestBatchLabel, MAX_BATCH_SIZE } from "@/lib/admin/codes";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { deName } from "@/lib/faculty/labels";
import { plural } from "@/lib/format";
import { generateCodesSchema } from "@/lib/validations/admin/codes";
import type { CodeYearOption } from "@/types/admin-codes";

const COUNT_PRESETS = [50, 100, 200, 500];

interface GenerateCodesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  years: CodeYearOption[];
  /** Labels already used in this faculty. */
  labels: string[];
  /** Server time of the render. */
  now: number;
  defaultDay: string;
  minDay: string;
  maxDay: string;
}

interface FormValues {
  facultyYearId: string;
  count: string;
  label: string;
  deadlineDay: string;
}

/** "Générer des codes": level, how many, batch label (suggested), last day to redeem. */
export function GenerateCodesSheet({ open, onOpenChange, years, labels, now, defaultDay, minDay, maxDay }: GenerateCodesSheetProps) {
  const router = useRouter();
  const { slug: faculty, name: facultyName } = useFaculty();
  const [initial] = useState<FormValues>({ facultyYearId: "", count: "100", label: "", deadlineDay: defaultDay });
  const [values, setValues] = useState(initial);
  const [labelTyped, setLabelTyped] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();

  const year = years.find((y) => y.id === values.facultyYearId) ?? null;
  const count = Number(values.count) || 0;
  const taken = values.label.trim() !== "" && labels.some((l) => labelKey(l) === labelKey(values.label));
  const dirty = (Object.keys(initial) as (keyof FormValues)[]).some((k) => values[k] !== initial[k]);

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }));
  }

  function chooseYear(id: string) {
    const next = years.find((y) => y.id === id);
    setValues((v) => ({
      ...v,
      facultyYearId: id,
      label: labelTyped || !next ? v.label : suggestBatchLabel(next.short, facultyName, new Date(now), labels),
    }));
  }

  function submit() {
    const input = { facultyYearId: values.facultyYearId, count: Number(values.count), label: values.label, deadlineDay: values.deadlineDay };
    const parsed = generateCodesSchema.safeParse(input);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    if (taken) return setErrors({ label: ["Ce nom de lot existe déjà dans cette faculté."] });
    setErrors({});
    startTransition(async () => {
      const result = await generateCodesAction({ faculty, ...input });
      if (!result.success) {
        setErrors(result.fieldErrors ?? {});
        return void toast.error(result.error);
      }
      toast.success(result.data.count === 1 ? "1 code généré." : `${result.data.count} codes générés.`);
      onOpenChange(false);
      router.push(batchPath(faculty, result.data.label));
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Générer des codes"
      description={`Codes d'activation ${deName(facultyName)}, valables pour un seul niveau. Chaque code donne un an d'accès.`}
      submitLabel={count > 0 ? `Générer ${plural(count, "code")}` : "Générer"}
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field data-invalid={errors.facultyYearId ? true : undefined}>
        <FieldLabel htmlFor="codes-year">Niveau</FieldLabel>
        <Select value={values.facultyYearId} onValueChange={chooseYear}>
          <SelectTrigger id="codes-year" className="w-full">
            <SelectValue placeholder="Choisis un niveau" />
          </SelectTrigger>
          <SelectContent>
            {years.map((y) => (
              <SelectItem key={y.id} value={y.id}>
                {y.name}
                {!y.isActive && <span className="text-muted-foreground"> · Masquée</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {year?.unlocksAllYears && (
          <FieldDescription className="text-xs">Débloque aussi les 6 années {deName(facultyName)}.</FieldDescription>
        )}
        <FieldError>{errors.facultyYearId?.[0] && "Choisis un niveau."}</FieldError>
      </Field>
      {year && !year.isActive && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <TriangleAlert className="text-amber-600" aria-hidden="true" />
          <AlertDescription>Cette année n&apos;est pas encore visible par les étudiants. Les codes fonctionneront quand même.</AlertDescription>
        </Alert>
      )}

      <Field data-invalid={errors.count ? true : undefined}>
        <FieldLabel htmlFor="codes-count">Nombre de codes</FieldLabel>
        <Input
          id="codes-count"
          inputMode="numeric"
          value={values.count}
          onChange={(e) => set("count", e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
        />
        <div className="flex flex-wrap gap-1.5">
          {COUNT_PRESETS.map((n) => (
            <Button key={n} type="button" size="sm" variant={count === n ? "secondary" : "outline"} className="h-7" onClick={() => set("count", String(n))}>
              {n}
            </Button>
          ))}
        </div>
        <FieldDescription className="text-xs">De 1 à {MAX_BATCH_SIZE} codes par lot.</FieldDescription>
        <FieldError>{errors.count?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.label || taken ? true : undefined}>
        <FieldLabel htmlFor="codes-label">Nom du lot</FieldLabel>
        <Input
          id="codes-label"
          value={values.label}
          maxLength={80}
          placeholder={`Rentrée ${new Date(now).getUTCFullYear()} – 3A ${facultyName}`}
          onChange={(e) => {
            setLabelTyped(true);
            set("label", e.target.value);
          }}
        />
        <FieldDescription className="text-xs">Unique dans la faculté. Il sert à retrouver le lot et nomme le fichier exporté.</FieldDescription>
        <FieldError>{taken ? "Ce nom de lot existe déjà dans cette faculté." : errors.label?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.deadlineDay ? true : undefined}>
        <FieldLabel htmlFor="codes-deadline">Dernier jour pour activer</FieldLabel>
        <Input id="codes-deadline" type="date" min={minDay} max={maxDay} value={values.deadlineDay} onChange={(e) => set("deadlineDay", e.target.value)} />
        <FieldDescription className="text-xs">
          Après cette date, les codes non utilisés sont refusés. L&apos;abonnement dure toujours un an à partir de l&apos;activation.
        </FieldDescription>
        <FieldError>{errors.deadlineDay?.[0]}</FieldError>
      </Field>

      <p className="flex gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Après la génération, le lot s&apos;ouvre avec l&apos;export CSV et l&apos;impression des cartes.
      </p>
    </FormSheet>
  );
}
