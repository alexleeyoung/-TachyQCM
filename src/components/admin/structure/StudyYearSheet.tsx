"use client";

import Link from "next/link";
import { History, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { openFacultyYearAction, updateFacultyYearAction } from "@/actions/admin/structure";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { entityLogHref } from "@/lib/admin/audit";
import { priceGapNote } from "@/lib/admin/faculties";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { promoDayOf } from "@/lib/faculty/price";
import { facultyYearFieldsSchema } from "@/lib/validations/admin/structure";
import type { AdminFacultyYear, AdminFacultyYearRow, LevelPrice } from "@/types/admin-faculties";

/** Open a level in this faculty, or edit an opened one. */
export type YearSheetTarget = { otherPrices: LevelPrice[] } & (
  | { mode: "open"; level: AdminFacultyYearRow["level"] }
  | { mode: "edit"; level: AdminFacultyYearRow["level"]; year: AdminFacultyYear }
);

/** The price students would pay with these values: the launch price while it is on and valid. */
function typedPrice(values: FormValues): number | null {
  const price = Number(values.priceDzd);
  const promo = Number(values.promoPriceDzd);
  if (values.launch && values.promoPriceDzd && values.promoEndDay >= todayInAlgiers() && promo < price) return promo;
  return values.priceDzd ? price : null;
}

interface FormValues {
  priceDzd: string;
  isActive: boolean;
  launch: boolean;
  promoPriceDzd: string;
  promoEndDay: string;
}

const digits = (value: string) => value.replace(/[^\d]/g, "");

function initialValues(target: YearSheetTarget, now: number): FormValues {
  if (target.mode === "open") return { priceDzd: "", isActive: true, launch: false, promoPriceDzd: "", promoEndDay: "" };
  const { year } = target;
  // A launch price that already ended is off: saving clears it
  const running = year.promoPriceDzd !== null && year.promoEndsAt !== null && new Date(year.promoEndsAt).getTime() > now;
  return {
    priceDzd: String(year.priceDzd),
    isActive: year.isActive,
    launch: running,
    promoPriceDzd: running ? String(year.promoPriceDzd) : "",
    promoEndDay: running ? promoDayOf(new Date(year.promoEndsAt!)) : "",
  };
}

/** Today in Algiers ("2026-12-04"), the earliest last day of a launch price. */
function todayInAlgiers(): string {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Price, launch price ("Prix de lancement": price + last day) and visibility of a faculty year. */
export function StudyYearSheet({ target, onClose }: { target: YearSheetTarget; onClose: () => void }) {
  const { id: facultyId, slug: faculty, name: facultyName } = useFaculty();
  const [initial] = useState(() => initialValues(target, Date.now()));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(true);
  const editing = target.mode === "edit" ? target.year : null;

  const dirty = (Object.keys(initial) as (keyof FormValues)[]).some((k) => values[k] !== initial[k]);
  const priceChanged = editing !== null && values.priceDzd.trim() !== initial.priceDzd;
  const herePrice = typedPrice(values);
  const gapNote =
    herePrice === null
      ? null
      : priceGapNote(target.level.name, facultyId, [
          { facultyId, facultyName, studyYearId: target.level.id, price: herePrice },
          ...target.otherPrices,
        ]);

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }));
  }

  function close() {
    setOpen(false);
    onClose();
  }

  function submit() {
    const parsed = facultyYearFieldsSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    setErrors({});
    startTransition(async () => {
      const result = editing
        ? await updateFacultyYearAction({
            faculty,
            id: editing.id,
            values,
            expected: {
              priceDzd: editing.priceDzd,
              isActive: editing.isActive,
              promoPriceDzd: editing.promoPriceDzd,
              promoEndsAt: editing.promoEndsAt,
            },
          })
        : await openFacultyYearAction({ faculty, studyYearId: target.level.id, values });
      if (!result.success) return void toast.error(result.error);
      toast.success(editing ? `${target.level.name} enregistrée.` : `${target.level.name} est ouverte à ${facultyName}.`);
      close();
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title={editing ? `${target.level.name} · ${facultyName}` : `Ouvrir ${target.level.name} à ${facultyName}`}
      description={
        editing
          ? "Prix, prix de lancement et visibilité de cette année dans la faculté."
          : "Les étudiants pourront l'acheter dès qu'elle est ouverte. Ajoute ensuite ses modules et cours."
      }
      submitLabel={editing ? "Enregistrer" : "Ouvrir l'année"}
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field data-invalid={errors.priceDzd ? true : undefined}>
        <FieldLabel htmlFor="year-price">Prix par an (DA)</FieldLabel>
        <Input id="year-price" inputMode="numeric" value={values.priceDzd} onChange={(e) => set("priceDzd", digits(e.target.value))} />
        <FieldError>{errors.priceDzd?.[0]}</FieldError>
      </Field>
      {priceChanged && (
        <Alert className="border-warning/40 bg-warning-soft/60">
          <TriangleAlert className="text-warning" aria-hidden="true" />
          <AlertDescription>
            Le nouveau prix s&apos;applique aux prochains achats. Les abonnements en cours et les reçus déjà envoyés gardent leur prix.
          </AlertDescription>
        </Alert>
      )}
      {gapNote && (
        <Alert className="border-warning/40 bg-warning-soft/60">
          <TriangleAlert className="text-warning" aria-hidden="true" />
          <AlertDescription>{gapNote}</AlertDescription>
        </Alert>
      )}

      <Field orientation="horizontal">
        <div className="grid flex-1 gap-1">
          <FieldLabel htmlFor="year-launch">Prix de lancement</FieldLabel>
          <FieldDescription className="text-xs">Un prix réduit jusqu&apos;à une date, affiché barré à côté du prix.</FieldDescription>
        </div>
        <Switch id="year-launch" checked={values.launch} onCheckedChange={(launch) => set("launch", launch)} />
      </Field>
      {values.launch && (
        <div className="grid gap-4 rounded-xl border bg-muted/30 p-3 sm:grid-cols-2">
          <Field data-invalid={errors.promoPriceDzd ? true : undefined}>
            <FieldLabel htmlFor="year-promo-price">Prix de lancement (DA)</FieldLabel>
            <Input
              id="year-promo-price"
              inputMode="numeric"
              value={values.promoPriceDzd}
              onChange={(e) => set("promoPriceDzd", digits(e.target.value))}
            />
            <FieldError>{errors.promoPriceDzd?.[0]}</FieldError>
          </Field>
          <Field data-invalid={errors.promoEndDay ? true : undefined}>
            <FieldLabel htmlFor="year-promo-end">Dernier jour</FieldLabel>
            <Input
              id="year-promo-end"
              type="date"
              min={todayInAlgiers()}
              value={values.promoEndDay}
              onChange={(e) => set("promoEndDay", e.target.value)}
            />
            <FieldError>{errors.promoEndDay?.[0]}</FieldError>
          </Field>
        </div>
      )}

      <Field orientation="horizontal">
        <div className="grid flex-1 gap-1">
          <FieldLabel htmlFor="year-active">Proposée à l&apos;achat</FieldLabel>
          <FieldDescription className="text-xs">
            Masquée : plus proposée sur la page Abonnement ; les abonnés actuels gardent leur accès.
          </FieldDescription>
        </div>
        <Switch id="year-active" checked={values.isActive} onCheckedChange={(isActive) => set("isActive", isActive)} />
      </Field>

      {editing && (
        <Link href={entityLogHref(["faculty_year"], editing.id)} className="inline-flex items-center gap-1.5 justify-self-start text-sm text-primary hover:underline">
          <History className="size-4" aria-hidden="true" /> Voir l&apos;historique de cette année
        </Link>
      )}
    </FormSheet>
  );
}
