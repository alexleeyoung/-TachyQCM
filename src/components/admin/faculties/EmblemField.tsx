"use client";

import { ImageUp, Info, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { Spinner } from "@/components/shared/Spinner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { prepareEmblem } from "@/lib/admin/emblem-image";
import { EMBLEM_ACCEPT, EMBLEM_MAX_BYTES } from "@/lib/admin/faculties";
import { cn } from "@/lib/utils";

/** What the form will do with the emblem when it is saved. */
export type EmblemChange = { kind: "keep" } | { kind: "new"; file: File; url: string } | { kind: "remove" };

interface PreviewFaculty {
  name: string;
  code: string;
  color: string;
  emblemKey: string | null;
}

interface EmblemFieldProps {
  faculty: PreviewFaculty;
  change: EmblemChange;
  onChange: (change: EmblemChange) => void;
  /** No public bucket configured: the monogram only. */
  disabled: boolean;
}

/** `previewSrc` for FacultyEmblem: the new local file, the monogram after "Retirer", else the saved key. */
export function emblemPreviewSrc(change: EmblemChange): string | null | undefined {
  if (change.kind === "new") return change.url;
  if (change.kind === "remove") return null;
  return undefined;
}

/**
 * Regional emblem: choose (PNG / WebP, square), replace or remove. The browser makes a
 * 256×256 WebP first; nothing is sent until the form is saved.
 */
export function EmblemField({ faculty, change, onChange, disabled }: EmblemFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const hasImage = change.kind === "new" || (change.kind === "keep" && faculty.emblemKey !== null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPreparing(true);
    const prepared = await prepareEmblem(file);
    setPreparing(false);
    if (inputRef.current) inputRef.current.value = "";
    if (!prepared.ok) return setError(prepared.error);
    if (change.kind === "new") URL.revokeObjectURL(change.url);
    onChange({ kind: "new", file: prepared.file, url: URL.createObjectURL(prepared.file) });
  }

  function remove() {
    if (change.kind === "new") URL.revokeObjectURL(change.url);
    setError(null);
    // A new image not saved yet: back to the saved one; else drop the saved one
    onChange(change.kind === "new" ? { kind: "keep" } : { kind: "remove" });
  }

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={inputId}>Emblème régional</FieldLabel>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={EMBLEM_ACCEPT}
          className="sr-only"
          disabled={disabled || preparing}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <Button type="button" variant="outline" size="sm" disabled={disabled || preparing} onClick={() => inputRef.current?.click()}>
          {preparing ? <Spinner className="size-4" /> : <ImageUp />}
          {hasImage ? "Remplacer" : "Choisir une image"}
        </Button>
        {hasImage && (
          <Button type="button" variant="ghost" size="sm" onClick={remove} disabled={preparing}>
            <Trash2 /> Retirer
          </Button>
        )}
        {change.kind === "remove" && <span className="text-xs text-muted-foreground">Le monogramme reviendra à l&apos;enregistrement.</span>}
      </div>
      <FieldDescription className="text-xs">
        {disabled
          ? "Envoi d'images indisponible : le stockage public (R2_PUBLIC_BUCKET) n'est pas configuré. La faculté affiche son monogramme."
          : `Un lieu ou un symbole de la ville. PNG ou WebP carré, ${EMBLEM_MAX_BYTES / 1024} Ko maximum (réduit à 256 × 256).`}
      </FieldDescription>
      <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        N&apos;utilise pas le logo officiel de l&apos;université sans son accord écrit.
      </p>
      <FieldError>{error}</FieldError>
    </Field>
  );
}

/** The emblem and the logo line at their real sizes, in light and dark. */
export function EmblemPreview({ faculty, change }: { faculty: PreviewFaculty; change: EmblemChange }) {
  const src = emblemPreviewSrc(change);
  return (
    <div className="grid gap-2" aria-label="Aperçu">
      <p className="text-sm font-medium">Aperçu</p>
      <div className="grid gap-2">
        {(["light", "dark"] as const).map((mode) => (
          <div
            key={mode}
            data-faculty-color={faculty.color}
            className={cn(
              "flex flex-wrap items-end justify-between gap-3 rounded-xl border bg-background p-3 text-foreground",
              mode === "dark" ? "dark" : "theme-preview-light",
            )}
          >
            <span className="w-full text-[0.6875rem] text-muted-foreground">{mode === "light" ? "Clair" : "Sombre"}</span>
            <div className="flex items-end gap-3">
              <figure className="grid justify-items-center gap-1">
                <FacultyEmblem faculty={faculty} size="lg" previewSrc={src} />
                <figcaption className="text-[0.625rem] text-muted-foreground">Page</figcaption>
              </figure>
              <figure className="grid justify-items-center gap-1">
                <FacultyEmblem faculty={faculty} size="md" previewSrc={src} />
                <figcaption className="text-[0.625rem] text-muted-foreground">Sélecteur</figcaption>
              </figure>
              <figure className="grid justify-items-center gap-1">
                <FacultyEmblem faculty={faculty} size="sm" previewSrc={src} />
                <figcaption className="text-[0.625rem] text-muted-foreground">Barre</figcaption>
              </figure>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex flex-col leading-none">
                <span className="text-base font-bold tracking-tight">
                  Tachy<span className="text-brand">QCM</span>
                </span>
                <span className="mt-0.5 text-xs font-semibold tracking-wide text-faculty [font-variant-caps:all-small-caps]">
                  {faculty.name || "Faculté"}
                </span>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
