import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { WeakCourse } from "@/types/dashboard";

// red < 50%, orange < 70%, green ≥ 70%
function rateColors(rate: number) {
  if (rate < 50) return { text: "text-wrong", bar: "[&>[data-slot=progress-indicator]]:bg-wrong" };
  if (rate < 70) return { text: "text-qroc", bar: "[&>[data-slot=progress-indicator]]:bg-qroc" };
  return { text: "text-correct", bar: "[&>[data-slot=progress-indicator]]:bg-correct" };
}

export function WeakestCourses({ courses }: { courses: WeakCourse[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cours à retravailler</CardTitle>
        <CardDescription>Tes taux de réussite les plus bas (10 questions minimum)</CardDescription>
      </CardHeader>
      <CardContent>
        {courses.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Réponds à au moins 10 questions d&apos;un cours pour voir tes points faibles.
          </p>
        ) : (
          <ul className="space-y-4">
            {courses.map((course) => (
              <WeakCourseRow key={course.courseId} course={course} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function WeakCourseRow({ course }: { course: WeakCourse }) {
  const colors = rateColors(course.successRate);
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2">
      <div className="min-w-0">
        <p className="truncate font-medium">{course.courseName}</p>
        <p className="truncate text-xs text-muted-foreground">{course.moduleName}</p>
      </div>
      <Button variant="outline" size="sm" asChild className="row-span-2">
        <Link href={`/sessions/new/qcm?course=${course.courseId}`}>S&apos;entraîner</Link>
      </Button>
      <div className="flex items-center gap-3">
        <Progress
          value={course.successRate}
          className={cn("h-1.5 flex-1", colors.bar)}
          aria-label={`Taux de réussite : ${course.successRate} %`}
        />
        <span className={cn("w-10 text-right text-xs font-medium tabular-nums", colors.text)}>
          {course.successRate} %
        </span>
      </div>
    </li>
  );
}

export function WeakestCoursesSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent className="space-y-4">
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
