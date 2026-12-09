import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { BarItem } from "@/types/admin-stats";

interface BarListProps {
  items: BarItem[];
  /** Accessible name of the list: "Abonnés actifs par faculté". */
  label: string;
  format: (value: number) => string;
  empty: string;
}

/**
 * Horizontal bars, one per row, the value at the tip. Faculty bars wear the faculty's
 * color (identity); level bars use the view's one accent. The name stays in the text ink.
 */
export function BarList({ items, label, format, empty }: BarListProps) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <ul aria-label={label} className="grid gap-3">
      {items.map((item) => {
        const width = item.value === 0 ? 0 : Math.max(2, (item.value / max) * 100);
        return (
          <li
            key={item.key}
            data-faculty-color={item.facultyColor ?? undefined}
            aria-label={`${item.label}${item.hidden ? " (masquée)" : ""} : ${format(item.value)}`}
            className="grid gap-1 text-sm sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center sm:gap-3"
          >
            <span className="flex min-w-0 items-center gap-1.5" aria-hidden="true">
              <span className="truncate font-medium">{item.label}</span>
              {item.hidden && <Badge variant="secondary">Masquée</Badge>}
            </span>
            <span className="flex min-w-0 items-center gap-2" aria-hidden="true">
              <span className="h-3 min-w-0 flex-1">
                <svg className="block h-3 w-full overflow-visible" role="presentation">
                  <rect
                    x="0"
                    y="0"
                    height="12"
                    width={`${width}%`}
                    rx="3"
                    className={cn(item.facultyColor ? "fill-faculty" : "fill-primary", "transition-[width] duration-300")}
                  />
                </svg>
              </span>
              <span className="w-16 shrink-0 text-right font-medium tabular-nums">{format(item.value)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
