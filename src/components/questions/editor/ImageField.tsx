"use client";

import { ImagePlus, ImageUp, Trash2 } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";

import { QuestionImage } from "@/components/sessions/player/ImageViewer";
import { Spinner } from "@/components/shared/Spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CONTENT_IMAGE_ACCEPT, IMAGE_ALT_MAX } from "@/lib/admin/content-image";
import { cn } from "@/lib/utils";

interface ImageFieldProps {
  /** "question" or "case": labels and the default alt text. */
  label: string;
  url: string;
  alt: string;
  /** Alt text shown in the placeholder ("Image de la question 3"). */
  defaultAlt: string;
  /** Public storage configured (else the button says why it can't upload). */
  enabled: boolean;
  disabled: boolean;
  uploading: boolean;
  altError?: string;
  /** A chosen, dropped or pasted file (the parent compresses and uploads it). */
  onFile: (file: File) => void;
  onAlt: (alt: string) => void;
  onRemove: () => void;
}

/**
 * Image of a question or a case: drop a file, pick one, or paste a screenshot anywhere in
 * the form (Ctrl + V, handled by the form). Preview with the player's zoomable viewer;
 * "Remplacer / Retirer"; optional alt text for screen readers.
 */
export function ImageField(props: ImageFieldProps) {
  const { url, enabled, disabled, uploading } = props;
  const inputId = useId();
  const altId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const blocked = !enabled || disabled || uploading;

  function pick(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (file) props.onFile(file);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (!blocked) pick(e.dataTransfer.files[0]);
  }

  const chooseButton = (
    <Button type="button" variant="outline" size="sm" disabled={blocked} onClick={() => inputRef.current?.click()}>
      {uploading ? <Spinner className="size-4" /> : url ? <ImageUp /> : <ImagePlus />}
      {uploading ? "Envoi…" : url ? "Remplacer" : "Ajouter une image"}
    </Button>
  );

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={inputId}>
        {props.label} <span className="font-normal text-muted-foreground">(facultatif)</span>
      </Label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={CONTENT_IMAGE_ACCEPT}
        className="sr-only"
        disabled={blocked}
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!blocked) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "grid gap-3 rounded-xl border border-dashed p-3 transition-colors motion-reduce:transition-none",
          over && "border-primary bg-primary/5",
        )}
      >
        {url ? (
          <>
            <QuestionImage src={url} alt={props.alt || props.defaultAlt} />
            <div className="flex flex-wrap items-center gap-2">
              {chooseButton}
              <Button type="button" variant="ghost" size="sm" disabled={disabled || uploading} onClick={props.onRemove}>
                <Trash2 /> Retirer
              </Button>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={altId} className="text-xs font-normal text-muted-foreground">
                Description pour les lecteurs d&apos;écran
              </Label>
              <Input
                id={altId}
                value={props.alt}
                maxLength={IMAGE_ALT_MAX}
                disabled={disabled}
                placeholder="ECG 12 dérivations"
                aria-invalid={props.altError ? true : undefined}
                onChange={(e) => props.onAlt(e.target.value)}
              />
              {props.altError && <p className="text-xs text-destructive">{props.altError}</p>}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {chooseButton}
            <p className="text-xs text-muted-foreground">
              {enabled
                ? "Glisse une image ici ou colle une capture (Ctrl + V). JPEG, PNG ou WebP, compressée avant l'envoi."
                : "Envoi d'images indisponible : le stockage public (R2_PUBLIC_BUCKET) n'est pas configuré."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
