import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export type ImportStepKey = "exam" | "file" | "check" | "done";

const STEPS: { key: ImportStepKey; label: string }[] = [
  { key: "exam", label: "Examen" },
  { key: "file", label: "Fichier" },
  { key: "check", label: "Vérification" },
  { key: "done", label: "Importé" },
];

/** ① Examen ──▶ ② Fichier ──▶ ③ Vérification ──▶ Importé ✓ */
export function ImportStepper({ step }: { step: ImportStepKey }) {
  const current = STEPS.findIndex((s) => s.key === step);
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" aria-label="Étapes de l'import">
      {STEPS.map((s, i) => {
        const state = i < current || step === "done" ? "done" : i === current ? "current" : "todo";
        return (
          <li key={s.key} className="flex items-center gap-2" aria-current={state === "current" ? "step" : undefined}>
            {i > 0 && <span className="h-px w-4 bg-border sm:w-8" aria-hidden="true" />}
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border text-xs font-semibold tabular-nums",
                state === "done" && "border-primary bg-primary text-primary-foreground",
                state === "current" && "border-primary text-primary",
                state === "todo" && "text-muted-foreground",
              )}
            >
              {state === "done" ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn(state === "todo" ? "text-muted-foreground" : "font-medium")}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
