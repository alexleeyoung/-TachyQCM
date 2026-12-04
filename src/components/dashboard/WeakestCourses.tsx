import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { cn } from "@/lib/utils";
import type { WeakCourse } from "@/types/dashboard";

// red < 50%, orange < 70%, green ≥ 70%
function rateColors(rate: number) {
  if (rate < 50) return { text: "text-wrong", dot: "bg-wrong", bar: "[&>[data-slot=progress-indicator]]:bg-wrong" };
  if (rate < 70) return { text: "text-qroc", dot: "bg-qroc", bar: "[&>[data-slot=progress-indicator]]:bg-qroc" };
  return { text: "text-correct", dot: "bg-correct", bar: "[&>[data-slot=progress-indicator]]:bg-correct" };
}

export function WeakestCourses({ courses, yearSlug }: { courses: WeakCourse[]; yearSlug: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold tracking-tight">Cours à retravailler</CardTitle>
        <CardDescription>Tes taux de réussite les plus bas (10 questions minimum)</CardDescription>
      </CardHeader>
      <CardContent>
        {courses.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            Réponds à au moins 10 questions d&apos;un cours pour voir tes points faibles.
          </p>
        ) : (
          <ul className="space-y-1">
            {courses.map((course) => (
              <WeakCourseRow key={course.courseId} course={course} yearSlug={yearSlug} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function WeakCourseRow({ course, yearSlug }: { course: WeakCourse; yearSlug: string }) {
  const colors = rateColors(course.successRate);
  return (
    <li className="-mx-2 flex items-center gap-4 rounded-xl p-2 transition-colors duration-150 hover:bg-muted/60">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold">
              <span className={cn("size-2 shrink-0 rounded-full", colors.dot)} aria-hidden="true" />
              <span className="truncate">{course.courseName}</span>
            </p>
            <p className="truncate pl-4 text-xs text-muted-foreground">{course.moduleName}</p>
          </div>
          <span className={cn("text-sm font-semibold tabular-nums", colors.text)}>{course.successRate} %</span>
        </div>
        <Progress
          value={course.successRate}
          className={cn("ml-4 h-1.5 w-auto", colors.bar)}
          aria-label={`Taux de réussite : ${course.successRate} %`}
        />
      </div>
      <Button variant="outline" size="sm" asChild className="rounded-xl">
        <FacultyLink href={`/sessions/new/qcm?year=${yearSlug}&course=${course.courseId}`}>
          <LinkPendingLabel>S&apos;entraîner</LinkPendingLabel>
        </FacultyLink>
      </Button>
    </li>
  );
}

export function WeakestCoursesSkeleton() {
  return (
    <Card aria-busy="true">
      <span className="sr-only">Chargement des cours à retravailler…</span>
      <CardHeader>
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent className="space-y-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-1.5 w-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
