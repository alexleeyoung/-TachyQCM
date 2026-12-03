"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { createSourceAction, updateSourceAction } from "@/actions/admin/structure";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { SOURCE_KINDS, SOURCE_KIND_LABELS, type SourceKind } from "@/lib/sessions/filters";
import { sourceFieldsSchema } from "@/lib/validations/admin/structure";
import type { AdminSource } from "@/types/admin-structure";

interface SourceSheetProps {
  /** null: create. */
  source: AdminSource | null;
  /** Order proposed to a new source (after the last one). */
  nextOrder: number;
  onClose: () => void;
}

export function SourceSheet({ source, nextOrder, onClose }: SourceSheetProps) {
  const initial = {
    name: source?.name ?? "",
    kind: (source?.kind ?? "EXTERNAT") as SourceKind,
    sortOrder: String(source?.sortOrder ?? nextOrder),
  };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(true);
  const dirty = values.name !== initial.name || values.kind !== initial.kind || values.sortOrder !== initial.sortOrder;

  function close() {
    setOpen(false);
    onClose();
  }

  function submit() {
    const parsed = sourceFieldsSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    setErrors({});
    startTransition(async () => {
      const result = source
        ? await updateSourceAction({
            id: source.id,
            values: parsed.data,
            expected: { name: source.name, kind: source.kind, sortOrder: source.sortOrder },
          })
        : await createSourceAction(parsed.data);
      if (!result.success) return void toast.error(result.error);
      toast.success(source ? `${parsed.data.name} enregistrée.` : `Source « ${parsed.data.name} » créée.`);
      close();
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title={source ? `Modifier ${source.name}` : "Nouvelle source"}
      description="Faculté ou concours d'où viennent les examens. Les étudiants filtrent par type, jamais par wilaya."
      submitLabel={source ? "Enregistrer" : "Créer la source"}
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor="source-name">Nom</FieldLabel>
        <Input
          id="source-name"
          value={values.name}
          maxLength={60}
          placeholder="Externat Alger"
          onChange={(e) => setValues({ ...values, name: e.target.value })}
        />
        <FieldError>{errors.name?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.kind ? true : undefined}>
        <FieldLabel>Type</FieldLabel>
        <RadioGroup
          value={values.kind}
          onValueChange={(kind) => setValues({ ...values, kind: kind as SourceKind })}
          aria-label="Type de source"
          className="grid gap-2 sm:grid-cols-3"
        >
          {SOURCE_KINDS.map((kind) => (
            <Label key={kind} htmlFor={`kind-${kind}`} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 font-normal has-data-[state=checked]:border-primary">
              <RadioGroupItem value={kind} id={`kind-${kind}`} />
              {SOURCE_KIND_LABELS[kind]}
            </Label>
          ))}
        </RadioGroup>
        <FieldError>{errors.kind?.[0]}</FieldError>
      </Field>

      <Field data-invalid={errors.sortOrder ? true : undefined}>
        <FieldLabel htmlFor="source-order">Ordre</FieldLabel>
        <Input
          id="source-order"
          inputMode="numeric"
          className="w-28"
          value={values.sortOrder}
          onChange={(e) => setValues({ ...values, sortOrder: e.target.value.replace(/[^\d]/g, "") })}
        />
        <FieldError>{errors.sortOrder?.[0]}</FieldError>
      </Field>
    </FormSheet>
  );
}
