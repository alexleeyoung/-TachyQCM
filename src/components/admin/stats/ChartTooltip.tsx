"use client";

interface ChartTooltipProps {
  /** Anchor x of the hovered mark, in chart pixels. */
  x: number;
  y: number;
  chartWidth: number;
  value: string;
  label: string;
}

const PAD = 8;
const LINE = 16;

/** Value first (strong), the day / month under it; kept inside the chart's width. */
export function ChartTooltip({ x, y, chartWidth, value, label }: ChartTooltipProps) {
  // Rough text width (≈ 7px per character at 12–13px): enough to size the box
  const width = Math.max(value.length, label.length) * 7 + PAD * 2;
  const height = LINE * 2 + PAD;
  const left = Math.min(Math.max(0, x - width / 2), Math.max(0, chartWidth - width));
  const top = Math.max(0, y - height - 10);

  return (
    <g transform={`translate(${left} ${top})`} pointerEvents="none" aria-hidden="true">
      <rect width={width} height={height} rx="6" className="fill-popover stroke-border" />
      <text x={PAD} y={PAD + 11} className="fill-popover-foreground text-[13px] font-semibold">
        {value}
      </text>
      <text x={PAD} y={PAD + 11 + LINE} className="fill-muted-foreground text-xs">
        {label}
      </text>
    </g>
  );
}
