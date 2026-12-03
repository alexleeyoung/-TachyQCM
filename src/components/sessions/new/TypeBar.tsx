import { QUESTION_KINDS } from "@/lib/sessions/filters";
import type { QuestionKind } from "@/lib/question-types";
import { cn } from "@/lib/utils";

const BAR_FILL: Record<QuestionKind, string> = {
  QCM: "fill-qcm",
  QCS: "fill-qcs",
  QROC: "fill-qroc",
  CAS_CLINIQUE: "fill-cas-clinique",
};

/** Thin bar of the question mix by type (type colors). Decorative: give the numbers in text too. */
export function TypeBar({
  total,
  byType,
  className,
}: {
  total: number;
  byType: Partial<Record<QuestionKind, number>>;
  className?: string;
}) {
  const parts = QUESTION_KINDS.filter((k) => (byType[k] ?? 0) > 0);
  const widths = parts.map((k) => (total > 0 ? ((byType[k] ?? 0) / total) * 100 : 0));
  const offsets = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" className={cn("h-2 w-full overflow-hidden rounded-full", className)} aria-hidden="true">
      <rect width="100" height="6" className="fill-muted" />
      {parts.map((kind, i) => (
        <rect key={kind} x={offsets[i]} width={widths[i]} height="6" className={BAR_FILL[kind]} />
      ))}
    </svg>
  );
}
