import { cn } from "@/lib/utils";

/** Circular progress (plain SVG). `value` is 0–100; the label is shown in the center. */
export function ProgressRing({
  value,
  label,
  srLabel,
  className,
  trackClassName = "text-muted",
  barClassName = "text-primary",
  size = 64,
  stroke = 6,
}: {
  value: number;
  label: string;
  srLabel: string;
  className?: string;
  trackClassName?: string;
  barClassName?: string;
  size?: number;
  stroke?: number;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, value)) / 100);

  return (
    <div className={cn("relative size-16 shrink-0", className)} role="img" aria-label={srLabel}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className={trackClassName} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn("transition-[stroke-dashoffset] duration-700 ease-out", barClassName)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}
