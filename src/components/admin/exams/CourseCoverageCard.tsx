import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ExamCourseCoverage } from "@/types/admin-exams";

/** Which courses of the module this exam covers, and how many questions each (helps tag questions right). */
export function CourseCoverageCard({ moduleName, courses }: { moduleName: string; courses: ExamCourseCoverage[] }) {
  const covered = courses.filter((c) => c.count > 0).length;
  const max = Math.max(1, ...courses.map((c) => c.count));
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Cours couverts</CardTitle>
        <CardDescription>
          {covered} / {courses.length} cours de {moduleName}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {courses.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ce module n&apos;a encore aucun cours.</p>
        ) : (
          <ul className="grid gap-2" aria-label="Questions par cours">
            {courses.map((c) => (
              <li key={c.id} className={cn("grid gap-1", c.count === 0 && "text-muted-foreground")}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate">{c.name}</span>
                  <span className="shrink-0 tabular-nums">{c.count}</span>
                </div>
                <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-1 w-full overflow-hidden rounded-full" aria-hidden="true">
                  <rect width="100" height="4" className="fill-muted" />
                  <rect width={(c.count / max) * 100} height="4" className="fill-primary/70" />
                </svg>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
