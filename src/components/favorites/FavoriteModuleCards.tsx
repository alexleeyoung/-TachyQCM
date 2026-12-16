"use client";

import { ChevronRight, Layers, Star } from "lucide-react";

import { moduleTile } from "@/components/sessions/new/module-style";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { formatRelative, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FavoriteModuleSummary } from "@/lib/favorites";

interface FavoriteModuleCardsProps {
  modules: FavoriteModuleSummary[];
  total: number;
  now: number;
  onPick: (moduleId: string) => void;
  onAll: () => void;
}

const CARD =
  "group flex h-full w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left shadow-card transition-[border-color,background-color,box-shadow] duration-150 outline-none hover:border-foreground/20 hover:shadow-card-hover focus-visible:ring-3 focus-visible:ring-ring/50";

/** First step of the favorites page: one card per module with favorites, then "Tous mes favoris". */
export function FavoriteModuleCards({ modules, total, now, onPick, onAll }: FavoriteModuleCardsProps) {
  return (
    <section aria-labelledby="favorite-modules-title" className="grid gap-3">
      <h2 id="favorite-modules-title" className="text-sm font-medium text-muted-foreground">
        Choisis un module
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {modules.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => onPick(m.id)} className={CARD}>
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl ring-1", moduleTile(m.index))}>
                <Layers className="size-5" aria-hidden="true" />
              </span>
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="truncate font-semibold">{m.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground tabular-nums">{plural(m.count, "favori")}</span>
                  <span className="flex items-center gap-1" aria-label={m.kinds.map((k) => TYPE_FILTER_META[k].label).join(", ")}>
                    {m.kinds.map((k) => {
                      const Icon = TYPE_FILTER_META[k].icon;
                      return <Icon key={k} className={cn("size-3.5", TYPE_FILTER_META[k].text)} aria-hidden="true" />;
                    })}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">dernier ajout {formatRelative(m.lastAddedAt, now)}</span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
        {modules.length > 1 && (
          <li>
            <button type="button" onClick={onAll} className={cn(CARD, "border-dashed bg-transparent shadow-none")}>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-amber-500">
                <Star className="size-5 fill-current" aria-hidden="true" />
              </span>
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="font-semibold">Tous mes favoris</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {plural(total, "favori")} · {modules.length} modules
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
