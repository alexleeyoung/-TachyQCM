"use client";

import { Check, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface InlineNameInputProps {
  /** Accessible name: "Nom du nouveau cours", "Renommer Cardiologie". */
  label: string;
  initialValue?: string;
  placeholder?: string;
  maxLength: number;
  pending: boolean;
  /** Error from the last save (shown under the input). */
  error?: string | null;
  /** After a save the parent closes it (rename) or remounts it empty with a new `key` (add, next row). */
  onSave: (value: string) => void;
  onCancel: () => void;
  className?: string;
}

/** Name input for inline create / rename: Enter saves, Escape cancels, focus on open. */
export function InlineNameInput({
  label,
  initialValue = "",
  placeholder,
  maxLength,
  pending,
  error,
  onSave,
  onCancel,
  className,
}: InlineNameInputProps) {
  const [value, setValue] = useState(initialValue);
  const ref = useRef<HTMLInputElement>(null);
  const errorId = useId();

  // Also after a save that remounted it empty (next row): fast typing of a whole list
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  function save() {
    if (pending) return;
    if (value.trim() === initialValue.trim() && initialValue) return onCancel();
    if (value.trim()) onSave(value);
  }

  return (
    <div className={cn("grid gap-1", className)}>
      <div className="flex items-center gap-1">
        <Input
          ref={ref}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          readOnly={pending}
          className="h-8"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onCancel();
            }
          }}
        />
        <Button size="icon-sm" variant="ghost" loading={pending} onClick={save} aria-label="Enregistrer">
          <Check />
        </Button>
        <Button size="icon-sm" variant="ghost" disabled={pending} onClick={onCancel} aria-label="Annuler">
          <X />
        </Button>
      </div>
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
