import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { masteryLevel, type MasteryLevel } from "@/lib/sessions/insights";
import type { ExamMine } from "@/lib/sessions/exams";
import type { ProgressState } from "@/components/sessions/exam/use-exam-progress";
import { cn } from "@/lib/utils";

/** Same thresholds and colors as the course mastery dots of the QCM builder. */
const SCORE_STYLE: Record<MasteryLevel, string> = {
  low: "bg-wrong/12 text-wrong",
  medium: "bg-qroc/12 text-qroc",
  high: "bg-correct/12 text-correct",
};

interface ExamStatusBadgeProps {
  mine: ExamMine | null;
  questionCount: number;
  state: ProgressState;
}

/**
 * Jamais fait: nothing. En cours: "En cours · 23/45" with a thin bar. Fait: the score.
 * Sits in the card's header row (fixed height), so arriving data never shifts the layout.
 */
export function ExamStatusBadge({ mine, questionCount, state }: ExamStatusBadgeProps) {
  if (state === "loading") return <Skeleton className="h-6 w-16 rounded-md" />;
  if (!mine || mine.status === "todo") return null;

  if (mine.status === "started") {
    const percent = questionCount > 0 ? Math.round((mine.answered / questionCount) * 100) : 0;
    return (
      <span className="relative inline-flex h-6 items-center overflow-hidden rounded-md bg-secondary px-2 text-xs font-medium whitespace-nowrap tabular-nums">
        En cours · {mine.answered}/{questionCount}
        <span className="sr-only"> questions répondues</span>
        <Progress value={percent} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-none bg-transparent" />
      </span>
    );
  }

  const score = mine.score ?? 0;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold tabular-nums",
        SCORE_STYLE[masteryLevel(score)],
      )}
    >
      <span className="sr-only">Fait, score </span>
      {score} %
    </span>
  );
}
