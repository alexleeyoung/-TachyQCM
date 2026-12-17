import { FacultyLink } from "@/components/faculty/FacultyLink";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { RateBar } from "@/components/statistics/RateBar";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { trainHref } from "@/lib/statistics";
import { cn } from "@/lib/utils";
import type { CourseStat } from "@/types/statistics";

/** "12 réponses · 58 %" for screen readers, "peu de réponses" included. */
export function rateText(answered: number, rate: number | null, fewAnswers: boolean): string {
  if (rate === null) return "pas encore de réponse";
  return `${plural(answered, "réponse")}, ${rate} % de réussite${fewAnswers ? ", peu de réponses" : ""}`;
}

/** One course: name, rate bar, answers and "S'entraîner"; `showModule` in the priority card. */
export function CourseStatRow({ course, yearSlug, showModule = false }: { course: CourseStat; yearSlug: string; showModule?: boolean }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
      <span className="grid min-w-0">
        <span className="truncate text-sm font-medium" title={course.name}>
          {course.name}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {showModule && `${course.moduleName} · `}
          {course.answered === 0 ? "pas encore travaillé" : plural(course.answered, "réponse")}
          {course.answered > 0 && course.fewAnswers && <span className="text-qroc"> · peu de réponses</span>}
        </span>
        <span className="sr-only">{rateText(course.answered, course.rate, course.fewAnswers)}</span>
      </span>
      <RateBar rate={course.rate} fewAnswers={course.fewAnswers} className={cn("col-span-2 row-start-2 sm:col-span-1 sm:row-start-1 sm:col-start-2")} />
      <Button variant="outline" size="sm" asChild className="col-start-2 row-start-1 rounded-xl sm:col-start-3">
        <FacultyLink href={trainHref(yearSlug, [course.id])} aria-label={`S'entraîner sur ${course.name}`}>
          <LinkPendingLabel>S&apos;entraîner</LinkPendingLabel>
        </FacultyLink>
      </Button>
    </li>
  );
}
