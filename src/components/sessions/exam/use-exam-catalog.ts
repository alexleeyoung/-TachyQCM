import { useMemo } from "react";

import type { ExamFilterOptions } from "@/components/sessions/exam/ExamFilterRows";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  buildSearchIndex,
  computeExamFacets,
  examRelaxSuggestions,
  matchesExamFilters,
  searchMatcher,
  searchTerms,
  sortExams,
  type ExamFilters,
  type ExamSort,
} from "@/lib/sessions/exam-filters";
import { PERIOD_ORDER, type ExamView } from "@/lib/sessions/exams";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import type { CatalogModule } from "@/types/session";

/** Search debounce (spec: 150 ms). */
const SEARCH_DEBOUNCE_MS = 150;

interface CatalogView {
  filters: ExamFilters;
  sort: ExamSort;
  query: string;
  examIds: string[];
}

/**
 * Everything the page shows from the year's catalog, computed on the client:
 * no server call while searching, filtering or sorting.
 */
export function useExamCatalog(exams: ExamView[], modules: CatalogModule[], view: CatalogView) {
  const { filters, sort, examIds } = view;

  // Static for the year
  const index = useMemo(() => buildSearchIndex(exams, modules), [exams, modules]);
  const options: ExamFilterOptions = useMemo(
    () => ({
      years: [...new Set(exams.map((e) => e.examYear))].sort((a, b) => b - a),
      periods: PERIOD_ORDER.filter((p) => exams.some((e) => e.period === p)),
      sourceKinds: SOURCE_KINDS.filter((k) => exams.some((e) => e.source.kind === k)),
      hasNew: exams.some((e) => e.isNew),
    }),
    [exams],
  );

  const query = useDebouncedValue(view.query, SEARCH_DEBOUNCE_MS);
  const terms = useMemo(() => searchTerms(query), [query]);
  const matches = useMemo(() => searchMatcher(index, terms), [index, terms]);

  const facets = useMemo(() => computeExamFacets(exams, filters, matches), [exams, filters, matches]);
  const visible = useMemo(
    () => sortExams(exams.filter((e) => (!matches || matches(e)) && matchesExamFilters(e, filters)), sort),
    [exams, filters, matches, sort],
  );
  const suggestions = useMemo(
    () => (visible.length === 0 ? examRelaxSuggestions(exams, filters, matches) : []),
    [visible.length, exams, filters, matches],
  );

  const visibleIds = new Set(visible.map((e) => e.id));
  const hiddenCount = examIds.filter((id) => !visibleIds.has(id)).length;

  return { query, terms, options, facets, visible, suggestions, hiddenCount };
}
