import { FacultyLink } from "@/components/faculty/FacultyLink";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { CoverageLine } from "@/components/statistics/CoverageLine";
import { RateBar } from "@/components/statistics/RateBar";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { poolHref, trainHref } from "@/lib/statistics";
import { cn } from "@/lib/utils";
import type { CourseStat } from "@/types/statistics";

/** "12 réponses · 58 %" for screen readers, "peu de réponses" included. */
export function rateText(answered: number, rate: number | null, fewAnswers: boolean): string {
  if (rate === null) return "pas encore de réponse";
  return `${plural(answered, "réponse")}, ${rate} % de réussite${fewAnswers ? ", peu de réponses" : ""}`;
}

const POOL_LINK = "font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none";

/** "Vues 12 / 30 · 5 erreurs · Jamais vues": coverage and the two builder shortcuts of a course. */
function CourseCoverage({ course, yearSlug }: { course: CourseStat; yearSlug: string }) {
  if (course.total === 0) return null;
  return (
    <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <CoverageLine seen={course.seen} total={course.total} />
      {course.wrong > 0 && (
        <FacultyLink
          href={poolHref(yearSlug, "MISTAKES", course.id)}
          className={cn(POOL_LINK, "text-danger")}
          aria-label={`Revoir mes ${plural(course.wrong, "erreur")} en ${course.name}`}
        >
          {plural(course.wrong, "erreur")}
        </FacultyLink>
      )}
      {course.seen < course.total && (
        <FacultyLink
          href={poolHref(yearSlug, "UNSEEN", course.id)}
          className={cn(POOL_LINK, "text-primary")}
          aria-label={`Questions jamais vues en ${course.name}`}
        >
          Jamais vues
        </FacultyLink>
      )}
    </span>
  );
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
        <CourseCoverage course={course} yearSlug={yearSlug} />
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
