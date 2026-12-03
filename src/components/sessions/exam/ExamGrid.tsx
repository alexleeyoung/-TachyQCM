"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ExamCard } from "@/components/sessions/exam/ExamCard";
import { moduleDot } from "@/components/sessions/new/module-style";
import { plural } from "@/lib/format";
import type { CatalogExam } from "@/lib/sessions/exams";
import { cn } from "@/lib/utils";
import type { CatalogModule } from "@/types/session";

/** Cards shown per module before "Voir les N autres". */
export const EXAMS_PER_MODULE = 9;

interface ExamGridProps {
  modules: CatalogModule[];
  /** Catalog order (newest first). */
  exams: CatalogExam[];
  /** Chosen exam ids, in session order. */
  selected: string[];
  full: boolean;
  onToggle: (examId: string) => void;
}

/** Exams of the visible modules, grouped by module in the year's order. */
export function ExamGrid({ modules, exams, selected, full, onToggle }: ExamGridProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const groups = modules
    .map((module) => ({ module, exams: exams.filter((e) => e.moduleId === module.id) }))
    .filter((g) => g.exams.length > 0);

  return (
    <div className="grid gap-8">
      {groups.map(({ module, exams: moduleExams }) => {
        const open = expanded.has(module.id);
        const shown = open ? moduleExams : moduleExams.slice(0, EXAMS_PER_MODULE);
        const hidden = moduleExams.length - shown.length;
        const headingId = `exam-module-${module.id}`;
        return (
          <section key={module.id} aria-labelledby={headingId} className="grid gap-3 motion-safe:animate-rise-in">
            <h2 id={headingId} className="flex items-center gap-2 text-base font-semibold tracking-tight">
              <span className={cn("size-2.5 rounded-full", moduleDot(module.index))} aria-hidden="true" />
              {module.name}
              <span className="text-sm font-normal text-muted-foreground tabular-nums">· {plural(moduleExams.length, "examen")}</span>
            </h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((exam) => {
                const index = selected.indexOf(exam.id);
                return (
                  <li key={exam.id}>
                    <ExamCard
                      exam={exam}
                      module={module}
                      order={index === -1 ? null : index + 1}
                      disabled={full && index === -1}
                      onToggle={onToggle}
                    />
                  </li>
                );
              })}
            </ul>
            {hidden > 0 && (
              <Button
                variant="outline"
                className="justify-self-center rounded-full"
                onClick={() => setExpanded((prev) => new Set(prev).add(module.id))}
              >
                Voir les {hidden} autres
                <ChevronDown aria-hidden="true" />
              </Button>
            )}
          </section>
        );
      })}
    </div>
  );
}
