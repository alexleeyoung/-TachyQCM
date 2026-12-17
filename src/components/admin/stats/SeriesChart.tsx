"use client";

import { useState } from "react";

import { ChartTooltip } from "@/components/admin/stats/ChartTooltip";
import { useElementWidth } from "@/hooks/use-element-width";
import { axisNumber, formatStat, niceMax, type StatUnit } from "@/lib/admin/stats";
import { cn } from "@/lib/utils";

export interface ChartPoint {
  key: string;
  value: number;
  /** Axis label ("déc.", "9 déc."). */
  tick: string;
  /** Tooltip / announcement label ("décembre 2026", "mardi 9 décembre"). */
  label: string;
  /** Tooltip / announcement text instead of the formatted value ("42 réponses · 71 %"). */
  valueText?: string;
}

interface SeriesChartProps {
  points: ChartPoint[];
  /** "Revenus par mois", for the focusable chart. */
  label: string;
  /** How values read: "184 500 DA" or "1 290" (a server page can't pass a function). */
  unit: StatUnit;
}

const HEIGHT = 200;
const TOP = 22;
const BOTTOM = 24;
const LEFT = 44;
const RIGHT = 12;
/** About this many pixels per x label; the rest are skipped (the last one always shows). */
const TICK_SPACING = 52;

type Kind = "line" | "bars";

/** 12 months, one 2px line in the accent with a light wash; the last value labelled. */
export function LineChart(props: SeriesChartProps) {
  return <SeriesChart {...props} kind="line" />;
}

/** One column per day, accent color, 4px rounded top; the hovered column shows its value. */
export function DailyBars(props: SeriesChartProps) {
  return <SeriesChart {...props} kind="bars" />;
}

function SeriesChart({ points, label, unit, kind }: SeriesChartProps & { kind: Kind }) {
  const format = formatStat(unit);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const plotW = Math.max(0, width - LEFT - RIGHT);
  const plotH = HEIGHT - TOP - BOTTOM;
  const base = TOP + plotH;
  const band = n > 0 ? plotW / n : 0;

  const xOf = (i: number) => (kind === "line" ? LEFT + (n <= 1 ? plotW / 2 : (i * plotW) / (n - 1)) : LEFT + i * band + band / 2);
  const yOf = (v: number) => base - (v / max) * plotH;
  const indexAt = (x: number) => {
    if (n === 0) return null;
    const raw = kind === "line" ? Math.round(((x - LEFT) / Math.max(1, plotW)) * (n - 1)) : Math.floor((x - LEFT) / Math.max(1, band));
    return Math.min(n - 1, Math.max(0, raw));
  };

  const every = Math.max(1, Math.ceil((n * TICK_SPACING) / Math.max(1, plotW)));
  const showTick = (i: number) => (n - 1 - i) % every === 0;
  const current = active === null ? null : points[active];
  const currentText = current ? (current.valueText ?? format(current.value)) : "";

  function onKeyDown(event: React.KeyboardEvent) {
    if (n === 0) return;
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n };
    const delta = moves[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    setActive((i) => Math.min(n - 1, Math.max(0, (i ?? n - 1) + delta)));
  }

  return (
    <div ref={ref} className="relative h-50 w-full">
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="group"
          aria-label={`${label}. Flèches gauche et droite pour lire chaque valeur.`}
          className="block touch-pan-y rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onPointerMove={(e) => setActive(indexAt(e.clientX - e.currentTarget.getBoundingClientRect().left))}
          // A tap fires no pointermove: pick the tapped value here (before focus picks the last one)
          onPointerDown={(e) => setActive(indexAt(e.clientX - e.currentTarget.getBoundingClientRect().left))}
          // A finger "leaves" right after the tap: keep the tooltip until the next tap or blur
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
          onFocus={() => setActive((i) => i ?? n - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {/* Grid and y ticks: 0, half, max */}
          {[0, max / 2, max].map((v) => (
            <g key={v} aria-hidden="true">
              <line x1={LEFT} x2={width - RIGHT} y1={yOf(v)} y2={yOf(v)} className="stroke-border" strokeWidth={1} />
              <text x={LEFT - 6} y={yOf(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                {axisNumber(v, max)}
              </text>
            </g>
          ))}

          {/* x ticks */}
          {points.map((p, i) =>
            showTick(i) ? (
              <text
                key={p.key}
                x={xOf(i)}
                y={HEIGHT - 6}
                textAnchor={kind === "line" && i === n - 1 ? "end" : "middle"}
                className="fill-muted-foreground text-[11px]"
                aria-hidden="true"
              >
                {p.tick}
              </text>
            ) : null,
          )}

          {kind === "line" ? <Line points={points} xOf={xOf} yOf={yOf} base={base} format={format} active={active} /> : (
            <Bars points={points} xOf={xOf} yOf={yOf} base={base} band={band} active={active} />
          )}

          {current && active !== null && (
            <>
              {kind === "line" && (
                <line x1={xOf(active)} x2={xOf(active)} y1={TOP} y2={base} className="stroke-muted-foreground/50" strokeWidth={1} aria-hidden="true" />
              )}
              <ChartTooltip x={xOf(active)} y={yOf(current.value)} chartWidth={width} value={currentText} label={current.label} />
            </>
          )}
        </svg>
      )}
      <span className="sr-only" aria-live="polite">
        {current ? `${current.label} : ${currentText}` : ""}
      </span>
    </div>
  );
}

interface MarksProps {
  points: ChartPoint[];
  xOf: (i: number) => number;
  yOf: (v: number) => number;
  base: number;
  active: number | null;
}

function Line({ points, xOf, yOf, base, format, active }: MarksProps & { format: (v: number) => string }) {
  if (points.length === 0) return null;
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i)},${yOf(p.value)}`).join(" ");
  const area = `${path} L${xOf(points.length - 1)},${base} L${xOf(0)},${base} Z`;
  const last = points.length - 1;
  const lastPoint = points[last];

  return (
    <g aria-hidden="true">
      <path d={area} className="fill-primary/10" />
      <path d={path} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {/* End value: the one direct label (hidden while a tooltip shows) */}
      {active === null && (
        <text x={xOf(last)} y={yOf(lastPoint.value) - 10} textAnchor="end" className="fill-foreground text-xs font-semibold tabular-nums">
          {format(lastPoint.value)}
        </text>
      )}
      {[active ?? last].map((i) => (
        <circle key={i} cx={xOf(i)} cy={yOf(points[i].value)} r={4.5} strokeWidth={2} className="fill-primary stroke-card" />
      ))}
    </g>
  );
}

function Bars({ points, xOf, yOf, base, band, active }: MarksProps & { band: number }) {
  const w = Math.max(1, Math.min(24, band - 2));
  return (
    <g aria-hidden="true">
      {points.map((p, i) => {
        if (p.value === 0) return null;
        const x = xOf(i) - w / 2;
        const top = yOf(p.value);
        const r = Math.min(4, w / 2, base - top);
        const d = `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
        return <path key={p.key} d={d} className={cn("fill-primary transition-opacity", active !== null && active !== i && "opacity-60")} />;
      })}
    </g>
  );
}
