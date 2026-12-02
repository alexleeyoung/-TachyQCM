"use client";

import type { Dispatch } from "react";

import { QUICK_START_STYLE, type QuickStart } from "@/components/sessions/new/QuickStarts";
import type { BuilderAction } from "@/lib/sessions/builder-state";
import type { BuilderData } from "@/types/session";

const EXPRESS_COUNT = 20;

/** Révision express, Mes erreurs, Dernière configuration (each hidden when it would be empty). */
export function buildQuickStarts({ data, dispatch }: { data: BuilderData; dispatch: Dispatch<BuilderAction> }): QuickStart[] {
  const allCourseIds = data.modules.flatMap((m) => m.courses.map((c) => c.id));
  const mistakes = data.groups.reduce((n, g) => (g.wrong ? n + g.count : n), 0);
  const items: QuickStart[] = [];

  if (data.groups.length > 0) {
    items.push({
      key: "express",
      title: "Révision express",
      description: `${EXPRESS_COUNT} questions au hasard de l'année`,
      ...QUICK_START_STYLE.express,
      onApply: () => dispatch({ type: "preset", preset: { courseIds: allCourseIds, limit: EXPRESS_COUNT, shuffle: true } }),
    });
  }
  if (mistakes > 0) {
    items.push({
      key: "mistakes",
      title: "Mes erreurs",
      description: `${mistakes} question${mistakes > 1 ? "s" : ""} à retravailler`,
      ...QUICK_START_STYLE.mistakes,
      onApply: () => dispatch({ type: "preset", preset: { courseIds: allCourseIds, pool: "MISTAKES" } }),
    });
  }
  const last = data.lastSetup;
  if (last) {
    items.push({
      key: "last",
      title: "Dernière configuration",
      description: `${last.courseIds.length} cours, mêmes filtres`,
      ...QUICK_START_STYLE.last,
      onApply: () =>
        dispatch({
          type: "preset",
          preset: { ...last, timeLimit: last.timing === "EXAM" ? last.timeLimitMinutes : null },
        }),
    });
  }
  return items;
}
