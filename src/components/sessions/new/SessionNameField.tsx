"use client";

import { PencilLine } from "lucide-react";
import { useId } from "react";

import { Input } from "@/components/ui/input";
import { SESSION_NAME_MAX } from "@/lib/sessions/naming";

interface SessionNameFieldProps {
  value: string;
  generated: string;
  onChange: (name: string) => void;
}

/** Optional: left empty, the session gets the name shown as the placeholder. */
export function SessionNameField({ value, generated, onChange }: SessionNameFieldProps) {
  const id = useId();
  const hintId = useId();
  return (
    <div className="grid gap-1.5 motion-safe:animate-rise-in">
      <label htmlFor={id} className="text-sm font-medium">
        Nom de la session <span className="font-normal text-muted-foreground">(facultatif)</span>
      </label>
      <div className="relative">
        <PencilLine className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, SESSION_NAME_MAX))}
          placeholder={generated}
          maxLength={SESSION_NAME_MAX}
          aria-describedby={hintId}
          autoComplete="off"
          className="h-12 rounded-xl bg-card pr-16 pl-10 text-base shadow-card md:text-base dark:shadow-none"
        />
        <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" aria-hidden="true">
          {value.length}/{SESSION_NAME_MAX}
        </span>
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        Laisse vide pour garder « {generated} ».
      </p>
    </div>
  );
}
