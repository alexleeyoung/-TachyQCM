import { rateStyle } from "@/components/statistics/rate-style";
import { cn } from "@/lib/utils";

/** A thin success-rate bar and its value (SVG width: no inline style). Hidden from screen readers: the row's text says it. */
export function RateBar({ rate, fewAnswers, className }: { rate: number | null; fewAnswers: boolean; className?: string }) {
  const style = rateStyle(rate, fewAnswers);
  const width = rate === null || rate === 0 ? 0 : Math.max(2, rate);
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)} aria-hidden="true">
      <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
        <svg className="block h-2 w-full" role="presentation">
          <rect x="0" y="0" height="8" width={`${width}%`} rx="4" className={cn(style.fill, "transition-[width] duration-300")} />
        </svg>
      </span>
      <span className={cn("w-11 shrink-0 text-right text-sm font-semibold tabular-nums", style.text)}>{rate === null ? "—" : `${rate} %`}</span>
    </span>
  );
}
