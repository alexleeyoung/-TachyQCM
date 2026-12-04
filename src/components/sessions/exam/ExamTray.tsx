"use client";

import { ArrowDown, ArrowUp, Clock, Eraser, EyeOff, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { moduleDot } from "@/components/sessions/new/module-style";
import { plural } from "@/lib/format";
import { examLabel, type CatalogExam } from "@/lib/sessions/exams";
import { formatDuration } from "@/lib/sessions/filters";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";
import { cn } from "@/lib/utils";
import type { CatalogModule } from "@/types/session";

export interface TrayItem {
  exam: CatalogExam;
  module: CatalogModule;
}

export interface TrayTotals {
  questions: number;
  cases: number;
  minutes: number;
}

interface ExamTrayProps {
  items: TrayItem[];
  totals: TrayTotals;
  onRemove: (examId: string) => void;
  onMove: (examId: string, offset: -1 | 1) => void;
  onClear: () => void;
  /** Chosen exams the catalog filters currently hide (they stay chosen). */
  hiddenCount: number;
  className?: string;
}

/** "Mes examens": the chosen exams in session order, removable and reorderable (buttons, no drag). */
export function ExamTray({ items, totals, onRemove, onMove, onClear, hiddenCount, className }: ExamTrayProps) {
  return (
    <section aria-label="Mes examens" className={cn("grid gap-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">
          Mes examens{" "}
          <span className="tabular-nums normal-case">
            · {items.length}/{MAX_SESSION_EXAMS}
          </span>
        </p>
        <Button
          variant="ghost"
          size="xs"
          className="text-muted-foreground hover:text-destructive"
          onClick={onClear}
          disabled={items.length === 0}
        >
          <Eraser aria-hidden="true" />
          Effacer
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          Touche un examen pour l&apos;ajouter. Ils s&apos;enchaîneront dans cet ordre.
        </p>
      ) : (
        <>
          <ol className="grid gap-1.5">
            {items.map(({ exam, module }, i) => (
              <li key={exam.id} className="flex items-center gap-2 rounded-xl bg-muted/50 py-1.5 pr-1 pl-2 motion-safe:animate-pop-in">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{examLabel({ ...exam, moduleName: module.name })}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={cn("size-1.5 shrink-0 rounded-full", moduleDot(module.index))} aria-hidden="true" />
                    <span className="shrink-0 tabular-nums">{exam.questionCount} questions</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onMove(exam.id, -1)}
                    disabled={i === 0}
                    aria-label={`Monter ${examLabel({ ...exam, moduleName: module.name })}`}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onMove(exam.id, 1)}
                    disabled={i === items.length - 1}
                    aria-label={`Descendre ${examLabel({ ...exam, moduleName: module.name })}`}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="hover:text-destructive"
                    onClick={() => onRemove(exam.id)}
                    aria-label={`Retirer ${examLabel({ ...exam, moduleName: module.name })}`}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </span>
              </li>
            ))}
          </ol>
          {hiddenCount > 0 && (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <EyeOff className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              {hiddenCount > 1
                ? `${hiddenCount} examens choisis sont masqués par les filtres.`
                : "1 examen choisi est masqué par les filtres."}
            </p>
          )}
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Total label="questions" value={totals.questions} />
            <Total label={totals.cases > 1 ? "cas cliniques" : "cas clinique"} value={totals.cases} />
            <div className="grid rounded-xl bg-muted/50 px-2 py-2">
              <dt className="order-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
                <Clock className="size-3" aria-hidden="true" />
                estimé
              </dt>
              <dd className="text-base font-semibold tabular-nums">≈ {formatDuration(totals.minutes)}</dd>
            </div>
          </dl>
          <p className="sr-only" role="status">
            {plural(items.length, "examen")}, {plural(totals.questions, "question")}
          </p>
        </>
      )}
    </section>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div className="grid rounded-xl bg-muted/50 px-2 py-2">
      <dt className="order-2 text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
