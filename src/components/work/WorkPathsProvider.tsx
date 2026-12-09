"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

import { workFacultyPath, type WorkArea } from "@/lib/work/paths";

interface WorkPathsValue {
  area: WorkArea;
  slug: string;
}

const WorkPathsContext = createContext<WorkPathsValue | null>(null);

/**
 * The area (admin panel or sub admin workspace) and faculty of the URL, so shared question
 * tools (exam table, coverage grid…) link to the same area they were opened in.
 */
export function WorkPathsProvider({ area, slug, children }: WorkPathsValue & { children: ReactNode }) {
  const value = useMemo(() => ({ area, slug }), [area, slug]);
  return <WorkPathsContext.Provider value={value}>{children}</WorkPathsContext.Provider>;
}

export function useWorkPaths(): WorkPathsValue & { path: (path?: string) => string } {
  const value = useContext(WorkPathsContext);
  if (!value) throw new Error("useWorkPaths must be used inside <WorkPathsProvider>");
  const { area, slug } = value;
  const path = useCallback((p: string = "/") => workFacultyPath(area, slug, p), [area, slug]);
  return { area, slug, path };
}
