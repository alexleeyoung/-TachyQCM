import { cn } from "@/lib/utils";

interface YearHistogramProps {
  years: number[];
  counts: Map<number, number>;
  from: number | null;
  to: number | null;
  onPick: (year: number) => void;
}

const BAR = 10;
const GAP = 3;
const HEIGHT = 48;
const MIN_BAR = 2;

/**
 * Questions per exam year (SVG, sized by attributes: no inline styles).
 * Bars inside the chosen range are colored; tapping a bar keeps only that year.
 */
export function YearHistogram({ years, counts, from, to, onPick }: YearHistogramProps) {
  const max = Math.max(1, ...years.map((y) => counts.get(y) ?? 0));
  const width = years.length * (BAR + GAP) - GAP;
  const inRange = (y: number) => (from === null || y >= from) && (to === null || y <= to);
  const summary = years.map((y) => `${y} : ${counts.get(y) ?? 0}`).join(", ");

  return (
    <figure className="grid gap-1">
      <svg
        viewBox={`0 0 ${width} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="h-14 w-full overflow-visible"
        role="img"
        aria-label={`Questions par année d'examen : ${summary}`}
      >
        {years.map((year, i) => {
          const count = counts.get(year) ?? 0;
          const h = count === 0 ? MIN_BAR : Math.max(MIN_BAR * 2, (count / max) * HEIGHT);
          return (
            <rect
              key={year}
              x={i * (BAR + GAP)}
              y={HEIGHT - h}
              width={BAR}
              height={h}
              rx={2}
              onClick={() => onPick(year)}
              className={cn(
                "cursor-pointer transition-[fill] duration-150",
                inRange(year) ? "fill-primary/75 hover:fill-primary" : "fill-muted-foreground/20 hover:fill-muted-foreground/40",
              )}
            >
              <title>{`${year} : ${count} question${count > 1 ? "s" : ""}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="flex justify-between text-[11px] text-muted-foreground tabular-nums" aria-hidden="true">
        <span>{years[0]}</span>
        <span>{years[years.length - 1]}</span>
      </figcaption>
    </figure>
  );
}
