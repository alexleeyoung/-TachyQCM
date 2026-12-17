import { Target } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { CourseStatRow } from "@/components/statistics/CourseStatRow";
import { Button } from "@/components/ui/button";
import { FEW_ANSWERS, trainHref } from "@/lib/statistics";
import type { CourseStat } from "@/types/statistics";

/** "À retravailler en priorité": the weakest courses with enough answers. Nothing when none has. */
export function PriorityCourses({ courses, yearSlug }: { courses: CourseStat[]; yearSlug: string }) {
  if (courses.length === 0) return null;
  return (
    <section aria-labelledby="stats-priority" className="grid gap-2 rounded-2xl border border-wrong/30 bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-wrong/10 text-wrong">
            <Target className="size-4" aria-hidden="true" />
          </span>
          <div className="grid">
            <h2 id="stats-priority" className="font-semibold">
              À retravailler en priorité
            </h2>
            <p className="text-xs text-muted-foreground">Tes taux les plus bas ({FEW_ANSWERS} réponses minimum)</p>
          </div>
        </div>
        {courses.length > 1 && (
          <Button size="sm" asChild className="rounded-xl">
            <FacultyLink href={trainHref(yearSlug, courses.map((c) => c.id))}>
              <LinkPendingLabel>S&apos;entraîner sur les {courses.length}</LinkPendingLabel>
            </FacultyLink>
          </Button>
        )}
      </div>
      <ul className="grid divide-y">
        {courses.map((course) => (
          <CourseStatRow key={course.id} course={course} yearSlug={yearSlug} showModule />
        ))}
      </ul>
    </section>
  );
}
