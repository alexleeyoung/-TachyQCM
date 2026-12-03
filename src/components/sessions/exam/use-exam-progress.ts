import { useEffect, useMemo, useState } from "react";

import { examMine, isNewExam, type CatalogExam, type ExamProgress, type ExamView } from "@/lib/sessions/exams";

export type ProgressState = "loading" | "ready" | "error";

/**
 * The student's progress, streamed after the catalog: the cards render at once
 * with `mine: null` (skeleton badges), then get their status when it resolves.
 * On failure the catalog keeps working without badges.
 */
export function useExamProgress(exams: CatalogExam[], progress: Promise<ExamProgress[]>, now: string) {
  const [byExam, setByExam] = useState<Map<string, ExamProgress> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    progress.then(
      (rows) => live && setByExam(new Map(rows.map((r) => [r.examId, r]))),
      (error: unknown) => {
        console.error("[exam-progress] failed", error);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [progress]);

  const views: ExamView[] = useMemo(() => {
    const today = new Date(now);
    return exams.map((e) => ({
      ...e,
      isNew: isNewExam(e, today),
      mine: byExam ? examMine(byExam.get(e.id), e.questionCount) : null,
    }));
  }, [exams, byExam, now]);

  const state: ProgressState = failed ? "error" : byExam ? "ready" : "loading";
  return { views, state };
}
