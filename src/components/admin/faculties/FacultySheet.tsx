"use client";

import { Check, Lock, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  checkFacultyAvailabilityAction,
  createFacultyAction,
  removeFacultyEmblemAction,
  setFacultyEmblemAction,
  updateFacultyAction,
} from "@/actions/admin/faculties";
import { EmblemField, EmblemPreview, type EmblemChange } from "@/components/admin/faculties/EmblemField";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  FACULTY_COLOR_LABELS,
  FACULTY_COLORS,
  isSlugLocked,
  slugProblem,
  suggestCode,
  suggestSlug,
  type FacultyColor,
} from "@/lib/admin/faculties";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { deName } from "@/lib/faculty/labels";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { cn } from "@/lib/utils";
import { facultyEditSchema, facultyFieldsSchema } from "@/lib/validations/admin/faculties";
import type { AdminFacultyRow } from "@/types/admin-faculties";

export type FacultySheetTarget = { mode: "create" } | { mode: "edit"; faculty: AdminFacultyRow };

interface FormValues {
  name: string;
  slug: string;
  fullName: string;
  code: string;
  color: FacultyColor | string;
  isActive: boolean;
}

const EMPTY: FormValues = { name: "", slug: "", fullName: "", code: "", color: "teal", isActive: false };

function initialValues(target: FacultySheetTarget): FormValues {
  if (target.mode === "create") return EMPTY;
  const { name, slug, fullName, code, color, isActive } = target.faculty;
  return { name, slug, fullName, code, color, isActive };
}

interface Availability {
  nameTaken: boolean;
  slugTaken: boolean;
  codeTaken: boolean;
  takenCodes: string[];
}

/** Create or edit a faculty: identity, color, emblem, visibility. Slug and code lock once used. */
export function FacultySheet({ target, emblemUploads, onClose }: { target: FacultySheetTarget; emblemUploads: boolean; onClose: () => void }) {
  const router = useRouter();
  const editing = target.mode === "edit" ? target.faculty : null;
  const [initial] = useState(() => initialValues(target));
  const [values, setValues] = useState(initial);
  // While creating, slug, code and full name follow the name until typed by hand
  const [typed, setTyped] = useState({ slug: editing !== null, code: editing !== null, fullName: editing !== null });
  const [emblem, setEmblem] = useState<EmblemChange>({ kind: "keep" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [taken, setTaken] = useState<Availability | null>(null);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(true);

  const slugLocked = editing !== null && isSlugLocked(editing.usage);
  const codeLocked = editing !== null && editing.usage.codes > 0;
  const dirty = emblem.kind !== "keep" || (Object.keys(initial) as (keyof FormValues)[]).some((k) => values[k] !== initial[k]);

  // Live "déjà pris" (and the codes in use, for the next free code)
  const probe = useDebouncedValue(`${values.name}|${values.slug}|${values.code}`, 300);
  const codeTypedRef = useRef(typed.code);
  useEffect(() => {
    let current = true;
    const [name, slug, code] = probe.split("|");
    void checkFacultyAvailabilityAction({ excludeId: editing?.id ?? null, name, slug, code }).then((result) => {
      if (!current || !result.success) return;
      setTaken(result.data);
      // A suggested code that turns out taken moves to the next free one
      if (result.data.codeTaken && !codeTypedRef.current && name.trim()) {
        setValues((v) => (v.name === name ? { ...v, code: suggestCode(name, result.data.takenCodes) } : v));
      }
    });
    return () => {
      current = false;
    };
  }, [probe, editing?.id]);

  const takenCodes = taken?.takenCodes;

  function setName(name: string) {
    setValues((v) => ({
      ...v,
      name,
      slug: typed.slug ? v.slug : suggestSlug(name),
      code: typed.code ? v.code : name.trim() ? suggestCode(name, takenCodes ?? []) : "",
      fullName: typed.fullName ? v.fullName : name.trim() ? `Faculté de médecine ${deName(name.trim())}` : "",
    }));
  }

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    if (field === "slug" || field === "code" || field === "fullName") setTyped((t) => ({ ...t, [field]: true }));
    if (field === "code") codeTypedRef.current = true;
    setValues((v) => ({ ...v, [field]: value }));
  }

  function close() {
    if (emblem.kind === "new") URL.revokeObjectURL(emblem.url);
    setOpen(false);
    onClose();
  }

  async function saveEmblem(id: string): Promise<boolean> {
    if (emblem.kind === "keep") return true;
    if (emblem.kind === "remove") {
      const removed = await removeFacultyEmblemAction({ id });
      if (!removed.success) toast.error(removed.error);
      return removed.success;
    }
    const form = new FormData();
    form.set("id", id);
    form.set("emblem", emblem.file);
    const uploaded = await setFacultyEmblemAction(form);
    if (!uploaded.success) toast.error(`Emblème : ${uploaded.error}`);
    return uploaded.success;
  }

  function submit() {
    const parsed = (editing ? facultyEditSchema : facultyFieldsSchema).safeParse(values);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    setErrors({});
    startTransition(async () => {
      if (editing) {
        const { name, slug, fullName, code, color, isActive } = editing;
        const result = await updateFacultyAction({
          id: editing.id,
          values: { ...parsed.data, isActive: values.isActive },
          expected: { name, slug, fullName, code, color, isActive },
        });
        if (!result.success) return void toast.error(result.error);
        await saveEmblem(editing.id);
        toast.success(`${parsed.data.name} enregistrée.`);
        close();
        return;
      }
      const result = await createFacultyAction(parsed.data);
      if (!result.success) return void toast.error(result.error);
      await saveEmblem(result.data.id);
      toast.success(`${parsed.data.name} est créée (masquée). Ouvre maintenant ses premières années.`);
      close();
      router.push(adminFacultyPath(result.data.slug, "/structure"));
    });
  }

  const preview = { name: values.name.trim(), code: values.code.toUpperCase() || "???", color: values.color, emblemKey: editing?.emblemKey ?? null };
  const slugHint = values.slug ? slugProblem(values.slug.trim().toLowerCase()) : null;
  const activating = editing !== null && values.isActive && !editing.isActive;

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title={editing ? `Modifier ${editing.name}` : "Nouvelle faculté"}
      description={editing ? "Identité, couleur, emblème et visibilité." : "Elle est créée masquée (« Bientôt » sur le sélecteur) : ouvre ses années, puis rends-la visible."}
      submitLabel={editing ? "Enregistrer" : "Créer la faculté"}
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field data-invalid={errors.name || taken?.nameTaken ? true : undefined}>
        <FieldLabel htmlFor="faculty-name">Nom</FieldLabel>
        <Input id="faculty-name" value={values.name} maxLength={40} placeholder="Oran" onChange={(e) => setName(e.target.value)} />
        <FieldDescription className="text-xs">Affiché sous le logo et sur le sélecteur de faculté.</FieldDescription>
        <FieldError>{errors.name?.[0] ?? (taken?.nameTaken ? "Une faculté porte déjà ce nom." : undefined)}</FieldError>
      </Field>

      <Field data-invalid={errors.fullName ? true : undefined}>
        <FieldLabel htmlFor="faculty-full-name">Nom complet</FieldLabel>
        <Input
          id="faculty-full-name"
          value={values.fullName}
          maxLength={120}
          placeholder="Faculté de médecine d'Oran"
          onChange={(e) => set("fullName", e.target.value)}
        />
        <FieldError>{errors.fullName?.[0]}</FieldError>
      </Field>

      <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
        <Field data-invalid={errors.slug || slugHint || taken?.slugTaken ? true : undefined}>
          <FieldLabel htmlFor="faculty-slug" className="flex items-center gap-1.5">
            Slug {slugLocked && <Lock className="size-3.5 text-muted-foreground" aria-label="verrouillé" />}
          </FieldLabel>
          <Input
            id="faculty-slug"
            value={values.slug}
            maxLength={40}
            disabled={slugLocked}
            placeholder="oran"
            onChange={(e) => set("slug", e.target.value.toLowerCase())}
          />
          <FieldDescription className="text-xs">
            {slugLocked ? "Verrouillé : la faculté a du contenu, des abonnés ou des codes." : `Adresse des étudiants : /${values.slug || "…"}`}
          </FieldDescription>
          <FieldError>{errors.slug?.[0] ?? slugHint ?? (taken?.slugTaken ? "Déjà pris." : undefined)}</FieldError>
        </Field>
        <Field data-invalid={errors.code || taken?.codeTaken ? true : undefined}>
          <FieldLabel htmlFor="faculty-code" className="flex items-center gap-1.5">
            Code {codeLocked && <Lock className="size-3.5 text-muted-foreground" aria-label="verrouillé" />}
          </FieldLabel>
          <Input
            id="faculty-code"
            value={values.code}
            maxLength={3}
            disabled={codeLocked}
            className="font-mono uppercase"
            placeholder="ORA"
            onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
          />
          <FieldDescription className="text-xs">{codeLocked ? "Imprimé sur des codes." : `TQ-${values.code.toUpperCase() || "…"}-…`}</FieldDescription>
          <FieldError>{errors.code?.[0] ?? (taken?.codeTaken ? "Déjà pris." : undefined)}</FieldError>
        </Field>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Couleur</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur de la faculté">
          {FACULTY_COLORS.map((color) => {
            const checked = values.color === color;
            return (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={FACULTY_COLOR_LABELS[color]}
                title={FACULTY_COLOR_LABELS[color]}
                data-faculty-color={color}
                onClick={() => set("color", color)}
                className={cn(
                  "flex size-9 items-center justify-center rounded-full bg-faculty text-faculty-foreground outline-none ring-offset-2 ring-offset-background transition-shadow focus-visible:ring-2 focus-visible:ring-ring",
                  checked && "ring-2 ring-foreground",
                )}
              >
                {checked && <Check className="size-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <FieldError>{errors.color?.[0]}</FieldError>
      </fieldset>

      <EmblemField faculty={preview} change={emblem} onChange={setEmblem} disabled={!emblemUploads} />
      <EmblemPreview faculty={preview} change={emblem} />

      {editing && (
        <Field orientation="horizontal">
          <div className="grid flex-1 gap-1">
            <FieldLabel htmlFor="faculty-active">Visible sur le site</FieldLabel>
            <FieldDescription className="text-xs">
              Masquée : « Bientôt » sur le sélecteur (avec « Me prévenir »), sans page publique, plan du site ni achat ; ses
              abonnés gardent leur accès.
            </FieldDescription>
          </div>
          <Switch id="faculty-active" checked={values.isActive} onCheckedChange={(isActive) => set("isActive", isActive)} />
        </Field>
      )}
      {activating && editing.openYears === 0 && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <TriangleAlert className="text-amber-600" aria-hidden="true" />
          <AlertDescription>
            Aucune année n&apos;est encore proposée : elle restera « Bientôt » sur le sélecteur jusqu&apos;à l&apos;ouverture
            d&apos;une année.
          </AlertDescription>
        </Alert>
      )}
    </FormSheet>
  );
}
