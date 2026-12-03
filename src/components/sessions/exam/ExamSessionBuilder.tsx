"use client";

import { useMemo, useReducer, useTransition } from "react";
import { toast } from "sonner";

import { createExamSessionAction } from "@/actions/sessions";
import { ExamGrid } from "@/components/sessions/exam/ExamGrid";
import { ExamModuleChips } from "@/components/sessions/exam/ExamModuleChips";
import { ExamMobileBar, ExamSummaryPanel, type ExamSummaryProps } from "@/components/sessions/exam/ExamStartBar";
import type { TrayItem } from "@/components/sessions/exam/ExamTray";
import { SessionNameField } from "@/components/sessions/new/SessionNameField";
import { plural } from "@/lib/format";
import {
  INITIAL_EXAM_BUILDER_STATE,
  examBuilderReducer,
  isSelectionFull,
} from "@/lib/sessions/exam-builder-state";
import { buildExamSessionName, estimateExamMinutes, type CatalogExam } from "@/lib/sessions/exams";
import { MAX_TIME_LIMIT_MINUTES } from "@/lib/validations/session";
import type { CatalogModule } from "@/types/session";

interface ExamSessionBuilderProps {
  yearId: string;
  /** Modules of the year that have at least one exam, in the year's order. */
  modules: CatalogModule[];
  exams: CatalogExam[];
}

/** Everything is computed here from the catalog: only Commencer calls the server. */
export function ExamSessionBuilder({ yearId, modules, exams }: ExamSessionBuilderProps) {
  const [state, dispatch] = useReducer(examBuilderReducer, INITIAL_EXAM_BUILDER_STATE);

  const examById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);
  const moduleById = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);
  const examCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of exams) counts.set(e.moduleId, (counts.get(e.moduleId) ?? 0) + 1);
    return counts;
  }, [exams]);

  const items: TrayItem[] = state.examIds.flatMap((id) => {
    const exam = examById.get(id);
    const examModule = exam && moduleById.get(exam.moduleId);
    return exam && examModule ? [{ exam, module: examModule }] : [];
  });
  const chosen = items.map((i) => i.exam);
  const totals = {
    questions: chosen.reduce((n, e) => n + e.questionCount, 0),
    cases: chosen.reduce((n, e) => n + e.caseCount, 0),
    minutes: estimateExamMinutes(chosen),
  };
  const timeLimit = state.timeLimit ?? Math.min(MAX_TIME_LIMIT_MINUTES, Math.max(1, totals.minutes));
  const generatedName = buildExamSessionName(items.map(({ exam, module }) => ({ ...exam, moduleName: module.name })));

  const visibleModules = state.moduleIds.length > 0 ? modules.filter((m) => state.moduleIds.includes(m.id)) : modules;

  function clear() {
    const previous = state.examIds;
    dispatch({ type: "clearExams" });
    toast("Sélection effacée", {
      description: `${plural(previous.length, "examen")} retiré${previous.length > 1 ? "s" : ""}.`,
      action: { label: "Annuler", onClick: () => dispatch({ type: "restoreExams", examIds: previous }) },
      duration: 5000,
    });
  }

  const [starting, startTransition] = useTransition();
  const canStart = items.length > 0;

  function start() {
    if (!canStart) return;
    startTransition(async () => {
      const result = await createExamSessionAction({
        yearId,
        examIds: state.examIds,
        name: state.name,
        timing: state.timing,
        timeLimitMinutes: state.timing === "EXAM" ? timeLimit : null,
      });
      // Only failures come back: a success redirects to the player
      if (result && !result.success) toast.error(result.error);
    });
  }

  const summary: ExamSummaryProps = {
    tray: {
      items,
      totals,
      onRemove: (examId) => dispatch({ type: "removeExam", examId }),
      onMove: (examId, offset) => dispatch({ type: "moveExam", examId, offset }),
      onClear: clear,
    },
    mode: {
      timing: state.timing,
      timeLimit,
      onTiming: (timing) => dispatch({ type: "timing", timing }),
      onTimeLimit: (minutes) => dispatch({ type: "timeLimit", minutes }),
    },
    start: { onStart: start, canStart, starting, count: totals.questions },
  };

  return (
    <>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-6">
          <SessionNameField value={state.name} generated={generatedName} onChange={(name) => dispatch({ type: "name", name })} />
          <ExamModuleChips
            modules={modules}
            examCounts={examCounts}
            selected={state.moduleIds}
            onToggle={(moduleId) => dispatch({ type: "toggleModule", moduleId })}
            onAll={() => dispatch({ type: "allModules" })}
          />
          <ExamGrid
            modules={visibleModules}
            exams={exams}
            selected={state.examIds}
            full={isSelectionFull(state.examIds)}
            onToggle={(examId) => dispatch({ type: "toggleExam", examId })}
          />
        </div>
        <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label="Résumé de la session">
          <ExamSummaryPanel {...summary} />
        </aside>
      </div>
      <ExamMobileBar {...summary} />
    </>
  );
}
