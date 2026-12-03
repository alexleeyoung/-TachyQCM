"use client";

import { TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateStudyYearAction } from "@/actions/admin/structure";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { studyYearFieldsSchema, type StudyYearFields } from "@/lib/validations/admin/structure";
import type { AdminStudyYear } from "@/types/admin-structure";

interface FormValues {
  name: string;
  priceDzd: string;
  isActive: boolean;
}

/** Edit a year's name, price and visibility. Slug and "débloque tout" are read-only. */
export function StudyYearSheet({ year, onClose }: { year: AdminStudyYear; onClose: () => void }) {
  const expected: StudyYearFields = { name: year.name, priceDzd: year.priceDzd, isActive: year.isActive };
  const initial: FormValues = { name: year.name, priceDzd: String(year.priceDzd), isActive: year.isActive };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(true);

  const dirty = values.name !== initial.name || values.priceDzd !== initial.priceDzd || values.isActive !== initial.isActive;
  const priceChanged = values.priceDzd.trim() !== initial.priceDzd;

  function close() {
    setOpen(false);
    onClose();
  }

  function submit() {
    const parsed = studyYearFieldsSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    setErrors({});
    startTransition(async () => {
      const result = await updateStudyYearAction({ id: year.id, values: parsed.data, expected });
      if (!result.success) return void toast.error(result.error);
      toast.success(`${parsed.data.name} enregistrée.`);
      close();
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title={`Modifier ${year.name}`}
      description={`Slug « ${year.slug} »${year.unlocksAllYears ? " · débloque toutes les années" : ""}`}
      submitLabel="Enregistrer"
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor="year-name">Nom</FieldLabel>
        <Input id="year-name" value={values.name} maxLength={60} onChange={(e) => setValues({ ...values, name: e.target.value })} />
        <FieldError>{errors.name?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.priceDzd ? true : undefined}>
        <FieldLabel htmlFor="year-price">Prix par an (DA)</FieldLabel>
        <Input
          id="year-price"
          inputMode="numeric"
          value={values.priceDzd}
          onChange={(e) => setValues({ ...values, priceDzd: e.target.value.replace(/[^\d]/g, "") })}
        />
        <FieldError>{errors.priceDzd?.[0]}</FieldError>
      </Field>
      {priceChanged && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <TriangleAlert className="text-amber-600" aria-hidden="true" />
          <AlertDescription>
            Le nouveau prix s&apos;applique aux prochains achats. Les abonnements en cours et les reçus déjà envoyés gardent leur prix.
          </AlertDescription>
        </Alert>
      )}

      <Field orientation="horizontal">
        <div className="grid flex-1 gap-1">
          <FieldLabel htmlFor="year-active">Proposée à l&apos;achat</FieldLabel>
          <FieldDescription className="text-xs">
            Masquée : plus proposée sur la page Abonnement ; les abonnés actuels gardent leur accès.
          </FieldDescription>
        </div>
        <Switch id="year-active" checked={values.isActive} onCheckedChange={(isActive) => setValues({ ...values, isActive })} />
      </Field>
    </FormSheet>
  );
}
