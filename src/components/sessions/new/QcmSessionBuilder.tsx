"use client";

import { useEffect, useMemo, useReducer, useTransition } from "react";
import { toast } from "sonner";

import { createQcmSessionAction } from "@/actions/sessions";
import { CoursePicker } from "@/components/sessions/new/CoursePicker";
import { FilterPanel } from "@/components/sessions/new/FilterPanel";
import { ModulePicker } from "@/components/sessions/new/ModulePicker";
import { QuickStarts } from "@/components/sessions/new/QuickStarts";
import { SessionNameField } from "@/components/sessions/new/SessionNameField";
import { MobileStartBar, SummaryPanel } from "@/components/sessions/new/SessionSummary";
import { buildQuickStarts } from "@/components/sessions/new/quick-starts";
import { useSelectionPreview } from "@/components/sessions/new/use-selection-preview";
import { builderReducer, initialBuilderState, type ModuleCourses } from "@/lib/sessions/builder-state";
import {
  computeFacets,
  effectiveLimit,
  estimateMinutes,
  examYearBounds,
  relaxSuggestions,
  SOURCE_KINDS,
  type QuestionFilters,
} from "@/lib/sessions/filters";
import { weakestCourseIds, type CourseMastery } from "@/lib/sessions/insights";
import { buildSessionName } from "@/lib/sessions/naming";
import { filtersToSearch } from "@/lib/sessions/url";
import type { BuilderData } from "@/types/session";

interface QcmSessionBuilderProps {
  data: BuilderData;
  initialFilters: QuestionFilters;
}

function yearRange(bounds: { min: number; max: number } | null): number[] {
  if (!bounds) return [];
  return Array.from({ length: bounds.max - bounds.min + 1 }, (_, i) => bounds.min + i);
}

export function QcmSessionBuilder({ data, initialFilters }: QcmSessionBuilderProps) {
  const { modules, groups, year } = data;

  // Static lookups for the year
  const moduleCourses: ModuleCourses = useMemo(() => new Map(modules.map((m) => [m.id, m.courses.map((c) => c.id)])), [modules]);
  const moduleIndex = useMemo(() => new Map(modules.map((m, i) => [m.id, i])), [modules]);
  const mastery: CourseMastery[] = useMemo(
    () => modules.flatMap((m) => m.courses.flatMap((c) => (c.mastery ? [{ courseId: c.id, ...c.mastery }] : []))),
    [modules],
  );
  const examYears = useMemo(() => yearRange(examYearBounds(groups)), [groups]);
  const examKinds = useMemo(() => SOURCE_KINDS.filter((k) => groups.some((g) => g.sourceKind === k)), [groups]);
  const reducer = useMemo(() => builderReducer(moduleCourses), [moduleCourses]);

  const [state, dispatch] = useReducer(reducer, undefined, () => initialBuilderState(initialFilters, moduleCourses));
  const { filters } = state;
  const hasCourses = filters.courseIds.length > 0;

  // Instant counts from the groups; exact total from the server (cases complete)
  const facets = useMemo(() => computeFacets(groups, filters), [groups, filters]);
  const preview = useSelectionPreview(year.id, filters);
  const total = preview.result?.total ?? facets.total;
  const byType = preview.result?.byType ?? {};
  const pending = hasCourses && preview.stale;

  const effective = effectiveLimit(state.limit, total);
  const caseShare = total > 0 ? (byType.CAS_CLINIQUE ?? 0) / total : 0;
  const estimate = estimateMinutes(effective, caseShare);
  const timeLimit = state.timeLimit ?? Math.max(1, estimate);
  const generatedName = buildSessionName(modules, filters);
  const suggestions = total === 0 && !pending ? relaxSuggestions(groups, filters) : [];

  // Keep the selection in the URL (no navigation, no server render)
  useEffect(() => {
    window.history.replaceState(null, "", filtersToSearch(year.slug, filters));
  }, [year.slug, filters]);

  const openCourseIds = new Set(
    (state.moduleIds.length > 0 ? state.moduleIds : modules.map((m) => m.id)).flatMap((id) => moduleCourses.get(id) ?? []),
  );
  const weakIds = weakestCourseIds(mastery, openCourseIds);

  const quickStarts = buildQuickStarts({ data, dispatch });

  function clearCourses() {
    const previous = filters.courseIds;
    dispatch({ type: "setCourses", courseIds: [] });
    toast("Sélection effacée", {
      description: `${previous.length} cours retiré${previous.length > 1 ? "s" : ""}.`,
      action: { label: "Annuler", onClick: () => dispatch({ type: "setCourses", courseIds: previous }) },
      duration: 5000,
    });
  }

  const [starting, startTransition] = useTransition();
  const canStart = hasCourses && total > 0 && !pending;

  function start() {
    if (!canStart) return;
    startTransition(async () => {
      const result = await createQcmSessionAction({
        filters: { yearId: year.id, ...filters },
        name: state.name,
        limit: state.limit === null ? null : effective,
        timing: state.timing,
        timeLimitMinutes: state.timing === "EXAM" ? timeLimit : null,
        shuffle: state.shuffle,
      });
      // Only failures come back: a success redirects to the session
      if (result && !result.success) toast.error(result.error);
    });
  }

  const summary = {
    modules,
    moduleIndex,
    selected: filters.courseIds,
    onRemove: (courseId: string) => dispatch({ type: "toggleCourse", courseId }),
    onClear: clearCourses,
    counter: {
      hasCourses,
      total,
      byType,
      pending,
      error: preview.error,
      suggestions,
      onRelax: (key: (typeof suggestions)[number]["key"]) => dispatch({ type: "relax", key }),
    },
    options: {
      total,
      limit: state.limit,
      effective,
      estimate,
      timing: state.timing,
      timeLimit,
      shuffle: state.shuffle,
      onLimit: (limit: number | null) => dispatch({ type: "limit", limit }),
      onTiming: (timing: typeof state.timing) => dispatch({ type: "timing", timing }),
      onTimeLimit: (minutes: number | null) => dispatch({ type: "timeLimit", minutes }),
      onShuffle: (shuffle: boolean) => dispatch({ type: "shuffle", shuffle }),
    },
    start: { onStart: start, canStart, starting, count: effective },
  };

  return (
    <>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-5">
          <QuickStarts items={quickStarts} />
          <SessionNameField value={state.name} generated={generatedName} onChange={(name) => dispatch({ type: "name", name })} />
          <ModulePicker modules={modules} selected={state.moduleIds} onToggle={(moduleId) => dispatch({ type: "toggleModule", moduleId })} />
          <CoursePicker
            modules={modules}
            moduleIndex={moduleIndex}
            openModuleIds={state.moduleIds}
            selected={filters.courseIds}
            counts={facets.byCourse}
            canPickWeak={weakIds.length > 0}
            onToggle={(courseId) => dispatch({ type: "toggleCourse", courseId })}
            onSetModule={(moduleId, all) => dispatch({ type: "setModuleCourses", moduleId, all })}
            onPickWeak={() => dispatch({ type: "selectCourses", courseIds: weakIds })}
          />
          <FilterPanel
            filters={filters}
            facets={facets}
            examYears={examYears}
            examKinds={examKinds}
            onPool={(pool) => dispatch({ type: "pool", pool })}
            onTypes={(types) => dispatch({ type: "types", types })}
            onYearFrom={(y) => dispatch({ type: "yearFrom", year: y })}
            onYearTo={(y) => dispatch({ type: "yearTo", year: y })}
            onPickYear={(y) => {
              dispatch({ type: "yearFrom", year: y });
              dispatch({ type: "yearTo", year: y });
            }}
            onSources={(kinds) => dispatch({ type: "sourceKinds", kinds })}
          />
          {/* Below lg the summary comes last in the column (the sticky bar starts the session) */}
          <SummaryPanel {...summary} variant="inline" className="lg:hidden" />
        </div>
        <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label="Résumé de la session">
          <SummaryPanel {...summary} variant="side" />
        </aside>
      </div>
      <MobileStartBar {...summary} />
    </>
  );
}
