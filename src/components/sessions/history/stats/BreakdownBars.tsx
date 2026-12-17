import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { BreakdownItem } from "@/types/session-history";

interface BreakdownBarsProps {
  title: string;
  items: BreakdownItem[];
  /** false while the score is hidden: the bars show the progress instead. */
  scoreVisible: boolean;
  /** Fill class per item ("fill-qcm" for the types); the one accent otherwise. */
  fillOf?: (item: BreakdownItem) => string;
  /** A link at the end of a row ("S'entraîner"). */
  actionOf?: (item: BreakdownItem) => ReactNode;
  /** "12 questions" (default) or "8 / 12 répondues". */
  detail?: "count" | "answered";
  /** "weakest" (default): the items come weakest first; "session": in the session's order (exams). */
  order?: "weakest" | "session";
}

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? "s" : ""}`;
}

/** Horizontal bars, weakest first (or in the session's order), the value at the tip, a hidden table for screen readers. */
export function BreakdownBars({ title, items, scoreVisible, fillOf, actionOf, detail = "count", order = "weakest" }: BreakdownBarsProps) {
  if (items.length === 0) return null;
  const valueOf = (item: BreakdownItem) => (scoreVisible ? item.score : item.total > 0 ? Math.round((item.answered / item.total) * 100) : 0);
  const detailOf = (item: BreakdownItem) =>
    detail === "answered" || !scoreVisible ? `${item.answered} / ${item.total} répondue${item.answered > 1 ? "s" : ""}` : plural(item.total, "question");

  return (
    <section aria-label={title} className="grid content-start gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {title}
        </h2>
        <span className="text-xs text-muted-foreground">{order === "session" ? "Dans l'ordre de la session" : scoreVisible ? "Du plus faible au plus fort" : "Progression"}</span>
      </div>

      <ul className="grid gap-3">
        {items.map((item) => {
          const value = valueOf(item);
          const width = value === null || value === 0 ? 0 : Math.max(2, value);
          return (
            <li key={item.key} className="grid gap-1 text-sm sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:items-center sm:gap-3">
              {/* The numbers are read from the table below; the row keeps its link */}
              <span className="grid min-w-0" aria-hidden="true">
                <span className="truncate font-medium" title={item.label}>
                  {item.label}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">{detailOf(item)}</span>
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-3 min-w-0 flex-1 rounded-[3px] bg-muted" aria-hidden="true">
                  <svg className="block h-3 w-full overflow-visible" role="presentation">
                    <rect x="0" y="0" height="12" width={`${width}%`} rx="3" className={cn(fillOf?.(item) ?? "fill-primary", "transition-[width] duration-300")} />
                  </svg>
                </span>
                <span className="w-11 shrink-0 text-right font-medium tabular-nums" aria-hidden="true">
                  {value === null ? "—" : `${value} %`}
                </span>
                {actionOf && <span className="shrink-0">{actionOf(item)}</span>}
              </span>
            </li>
          );
        })}
      </ul>

      {/* sr-only on a div: a table ignores the 1px height and would keep its full height */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Élément</th>
              <th scope="col">{scoreVisible ? "Score" : "Progression"}</th>
              <th scope="col">Questions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const value = valueOf(item);
              return (
                <tr key={item.key}>
                  <th scope="row">{item.label}</th>
                  <td>{value === null ? "pas encore de réponse" : `${value} %`}</td>
                  <td>{detailOf(item)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
