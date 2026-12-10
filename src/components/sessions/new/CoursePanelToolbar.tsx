"use client";

import { ArrowDownUp, Flame, Search, X } from "lucide-react";
import type { RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FacetChip } from "@/components/sessions/exam/FacetChip";
import {
  COURSE_SORTS,
  QUICK_FILTERS,
  type CourseQuickFilter,
  type CourseSort,
  type CourseView,
} from "@/lib/sessions/course-picker";
import { cn } from "@/lib/utils";

interface ToolbarProps {
  view: CourseView;
  showSearch: boolean;
  /** Quick filter counts over the chosen modules. */
  quickCounts: Record<CourseQuickFilter, number>;
  searchRef: RefObject<HTMLInputElement | null>;
  showShortcut: boolean;
  onQuery: (query: string) => void;
  onQuick: (key: CourseQuickFilter) => void;
  onSort: (sort: CourseSort) => void;
}

/** Search, sort and quick filters above the course list. */
export function CoursePanelToolbar({ view, showSearch, quickCounts, searchRef, showShortcut, onQuery, onQuick, onSort }: ToolbarProps) {
  return (
    <div className="grid gap-2.5">
      <div className="flex gap-2">
        {showSearch && (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              ref={searchRef}
              type="search"
              value={view.query}
              onChange={(e) => onQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && view.query && (e.preventDefault(), onQuery(""))}
              placeholder="Rechercher…"
              aria-label="Rechercher un cours dans les modules choisis"
              className="h-10 rounded-xl bg-card pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {view.query ? (
              <Button
                variant="ghost"
                size="icon-xs"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full text-muted-foreground"
                onClick={() => onQuery("")}
                aria-label="Effacer la recherche"
              >
                <X aria-hidden="true" />
              </Button>
            ) : (
              showShortcut && <Kbd className="absolute top-1/2 right-3 hidden -translate-y-1/2 md:inline-flex">/</Kbd>
            )}
          </div>
        )}
        <Select value={view.sort} onValueChange={(v) => onSort(v as CourseSort)}>
          <SelectTrigger className={cn("h-10 rounded-xl bg-card", !showSearch && "ml-auto")} aria-label="Trier les cours">
            <ArrowDownUp className="text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground max-sm:sr-only">Trier :</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {COURSE_SORTS.map((sort) => (
              <SelectItem key={sort.key} value={sort.key}>
                {sort.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ul aria-label="Filtres rapides" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {QUICK_FILTERS.map((q) => (
          <li key={q.key} className="shrink-0">
            <FacetChip pressed={view.quick.includes(q.key)} onClick={() => onQuick(q.key)} count={quickCounts[q.key]} unit="cours">
              {q.key === "hot" && <Flame className="size-3.5 text-qroc" aria-hidden="true" />}
              {q.label}
            </FacetChip>
          </li>
        ))}
      </ul>
    </div>
  );
}
