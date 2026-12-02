"use client";

import { useEffect, useRef, useState } from "react";

import { previewQcmSessionAction } from "@/actions/sessions";
import type { QuestionFilters } from "@/lib/sessions/filters";
import type { PreviewResult } from "@/types/session";

const DEBOUNCE_MS = 250;

interface PreviewState {
  /** Filters the result belongs to (JSON), to know when it is stale. */
  key: string;
  result: PreviewResult | null;
  error: string | null;
}

export interface SelectionPreview {
  /** Server count for the current filters, or the last one while a new count runs. */
  result: PreviewResult | null;
  /** The shown result is for older filters (a new count is on its way). */
  stale: boolean;
  error: string | null;
}

/**
 * Exact count from the server (clinical cases complete), debounced; only the
 * latest request updates the state. Nothing is requested without a course.
 */
export function useSelectionPreview(yearId: string, filters: QuestionFilters): SelectionPreview {
  const key = JSON.stringify(filters);
  const [state, setState] = useState<PreviewState>({ key: "", result: null, error: null });
  const latest = useRef(0);
  const hasCourses = filters.courseIds.length > 0;

  useEffect(() => {
    if (!hasCourses) return;
    const requestId = ++latest.current;
    const timer = setTimeout(async () => {
      const response = await previewQcmSessionAction({ yearId, ...(JSON.parse(key) as QuestionFilters) }).catch(() => null);
      if (requestId !== latest.current) return;
      if (response?.success) setState({ key, result: response.data, error: null });
      else setState((s) => ({ key, result: s.result, error: response?.error ?? "Le comptage a échoué. Réessaie." }));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [yearId, key, hasCourses]);

  if (!hasCourses) return { result: null, stale: false, error: null };
  return { result: state.result, stale: state.key !== key, error: state.key === key ? state.error : null };
}
