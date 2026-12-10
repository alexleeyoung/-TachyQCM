"use client";

import { useEffect, useMemo, useReducer, useTransition } from "react";
import { toast } from "sonner";

import { createExamSessionAction } from "@/actions/sessions";
import { ActiveFilterChips } from "@/components/sessions/exam/ActiveFilterChips";
import { ExamCardsSkeleton } from "@/components/sessions/exam/ExamBuilderSkeleton";
import { ExamFilterBar } from "@/components/sessions/exam/ExamFilterBar";
import { ExamGrid, ExamNoMatch } from "@/components/sessions/exam/ExamGrid";
import { ExamModuleChips } from "@/components/sessions/exam/ExamModuleChips";
import { ExamMobileBar, ExamSummaryPanel, type ExamSummaryProps } from "@/components/sessions/exam/ExamStartBar";
import type { TrayItem } from "@/components/sessions/exam/ExamTray";
import { useExamCatalog } from "@/components/sessions/exam/use-exam-catalog";
import { useExamProgress } from "@/components/sessions/exam/use-exam-progress";
import { SessionNameField } from "@/components/sessions/new/SessionNameField";
import { plural } from "@/lib/format";
import { examBuilderReducer, initialExamBuilderState, isSelectionFull } from "@/lib/sessions/exam-builder-state";
import { examStateToSearch, type ExamFilterToggle, type ExamUrlState } from "@/lib/sessions/exam-filters";
import {
  buildExamSessionName,
  estimateExamMinutes,
  periodLabel,
  pickSamePeriod,
  type CatalogExam,
  type ExamPeriod,
  type ExamProgress,
} from "@/lib/sessions/exams";
import { MAX_SESSION_EXAMS, MAX_TIME_LIMIT_MINUTES } from "@/lib/validations/session";
import type { CatalogModule } from "@/types/session";

interface ExamSessionBuilderProps {
  yearId: string;
  yearSlug: string;
  /** Modules of the year that have at least one exam, in the year's order. */
  modules: CatalogModule[];
  exams: CatalogExam[];
  /** Filters, sort, search and selection read from the URL (already validated). */
  initial: ExamUrlState;
  /** The student's progress per exam, streamed after the catalog (not cached). */
  progress: Promise<ExamProgress[]>;
  /** Server time (ISO), for the "Nouveau" badge: same result on the server and the client. */
  now: string;
}

/** Everything is computed here from the catalog: only Commencer calls the server. */
export function ExamSessionBuilder({ yearId, yearSlug, modules, exams, initial, progress, now }: ExamSessionBuilderProps) {
  const [state, dispatch] = useReducer(examBuilderReducer, initial, initialExamBuilderState);
  const { views, state: progressState } = useExamProgress(exams, progress, now);
  const progressReady = progressState === "ready";
  const catalog = useExamCatalog(views, modules, state);

  const examById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);
  const moduleById = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);
  const moduleNames = useMemo(() => new Map(modules.map((m) => [m.id, m.name])), [modules]);

  // Keep the page in the URL (no navigation, no server render)
  const { filters, sort, examIds } = state;
  const urlQuery = catalog.query;
  useEffect(() => {
    window.history.replaceState(null, "", examStateToSearch(yearSlug, { filters, sort, query: urlQuery, examIds }));
  }, [yearSlug, filters, sort, urlQuery, examIds]);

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

  const toggleFilter = (toggle: ExamFilterToggle) => dispatch({ type: "toggleFilter", toggle });
  const clearAll = () => dispatch({ type: "clearFilters" });

  function clear() {
    const previous = state.examIds;
    dispatch({ type: "clearExams" });
    toast("Sélection effacée", {
      description: `${plural(previous.length, "examen")} retiré${previous.length > 1 ? "s" : ""}.`,
      action: { label: "Annuler", onClick: () => dispatch({ type: "restoreExams", examIds: previous }) },
      duration: 5000,
    });
  }

  /** "Mêmes périodes": replaces the selection with one period of every year (chosen modules only). */
  function samePeriod(period: ExamPeriod) {
    const examIds = pickSamePeriod(views, period, state.filters.moduleIds, MAX_SESSION_EXAMS);
    const label = `Toutes les ${periodLabel(period)}`;
    if (examIds.length === 0) {
      toast.info(`${label} : aucun examen à ajouter.`);
      return;
    }
    const previous = state.examIds;
    dispatch({ type: "restoreExams", examIds });
    toast(`${label}`, {
      description: `${plural(examIds.length, "examen")} dans ta sélection.`,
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
      hiddenCount: catalog.hiddenCount,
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
            counts={catalog.facets.byModule}
            selected={state.filters.moduleIds}
            onToggle={(value) => toggleFilter({ key: "moduleIds", value })}
            onAll={() => dispatch({ type: "clearFilter", key: "moduleIds" })}
          />
          <div className="grid gap-3">
            <ExamFilterBar
              query={state.query}
              onQuery={(query) => dispatch({ type: "query", query })}
              sort={state.sort}
              onSort={(value) => dispatch({ type: "sort", sort: value })}
              shown={catalog.visible.length}
              options={catalog.options}
              filters={state.filters}
              facets={catalog.facets}
              onToggle={toggleFilter}
              onClearYears={() => dispatch({ type: "clearFilter", key: "years" })}
              onSamePeriod={samePeriod}
              progressReady={progressReady}
            />
            <ActiveFilterChips
              shown={catalog.visible.length}
              total={exams.length}
              filters={state.filters}
              query={catalog.query}
              moduleNames={moduleNames}
              onToggle={toggleFilter}
              onClearQuery={() => dispatch({ type: "query", query: "" })}
              onClearAll={clearAll}
            />
          </div>
          {progressState === "loading" && state.filters.status.length > 0 ? (
            // A Statut filter can't match before the progress arrives: no false "Aucun examen"
            <div aria-busy="true">
              <span className="sr-only">Chargement de ta progression…</span>
              <ExamCardsSkeleton />
            </div>
          ) : catalog.visible.length === 0 ? (
            <ExamNoMatch suggestions={catalog.suggestions} onRelax={(key) => dispatch({ type: "relax", key })} onClearAll={clearAll} />
          ) : (
            <ExamGrid
              yearId={yearId}
              progressState={progressState}
              modules={modules}
              exams={catalog.visible}
              grouped={state.sort === "module"}
              terms={catalog.terms}
              selected={state.examIds}
              full={isSelectionFull(state.examIds)}
              onToggle={(examId) => dispatch({ type: "toggleExam", examId })}
            />
          )}
        </div>
        <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label="Résumé de la session">
          <ExamSummaryPanel {...summary} />
        </aside>
      </div>
      <ExamMobileBar {...summary} />
    </>
  );
}
