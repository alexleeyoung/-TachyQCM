"use client";

import { Fragment, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COLUMN_LABELS, OPTION_COLUMNS, type ColumnKey } from "@/lib/admin/import/columns";
import type { RowCells } from "@/lib/admin/import/parse";
import { cn } from "@/lib/utils";

interface RowEditorProps {
  cells: RowCells;
  courseNames: readonly string[];
  pending: boolean;
  onApply: (cells: RowCells) => void;
  onCancel: () => void;
}

/** Inline fix of one row: every cell editable, checked again on the server with the whole file. */
export function RowEditor({ cells, courseNames, pending, onApply, onCancel }: RowEditorProps) {
  const [values, setValues] = useState(cells);
  const id = useId();
  const set = (key: ColumnKey, value: string) => setValues((v) => ({ ...v, [key]: value }));

  const text = (key: ColumnKey, props: { className?: string; list?: string; placeholder?: string } = {}) => (
    <div className={cn("grid gap-1", props.className)}>
      <Label htmlFor={`${id}-${key}`} className="text-xs">
        {COLUMN_LABELS[key]}
      </Label>
      <Input id={`${id}-${key}`} value={values[key]} list={props.list} placeholder={props.placeholder} onChange={(e) => set(key, e.target.value)} />
    </div>
  );

  const area = (key: ColumnKey, className?: string) => (
    <div className={cn("grid gap-1", className)}>
      <Label htmlFor={`${id}-${key}`} className="text-xs">
        {COLUMN_LABELS[key]}
      </Label>
      <Textarea id={`${id}-${key}`} value={values[key]} rows={2} onChange={(e) => set(key, e.target.value)} />
    </div>
  );

  return (
    <form
      className="mt-1 grid gap-3 rounded-lg border bg-muted/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(values);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {text("type", { placeholder: "QCM, QCS ou QROC" })}
        {text("cours", { className: "col-span-2", list: `${id}-courses` })}
        {text("cas", { placeholder: "vide = hors cas" })}
      </div>
      <datalist id={`${id}-courses`}>
        {courseNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {(values.cas !== "" || values.enonce_cas !== "") && area("enonce_cas")}
      {area("enonce")}
      <div className="grid gap-3 sm:grid-cols-2">
        {OPTION_COLUMNS.map((c) => (
          <Fragment key={c}>{text(c)}</Fragment>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        {text("reponses", { placeholder: "ex. AC" })}
        {area("reponse_modele")}
      </div>
      {area("explication")}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" loading={pending}>
          Vérifier la ligne
        </Button>
      </div>
    </form>
  );
}
