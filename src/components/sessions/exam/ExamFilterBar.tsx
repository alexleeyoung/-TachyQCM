"use client";

import { Search } from "lucide-react";
import { useEffect, useRef } from "react";

import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { ExamFilterRows, type ExamFilterRowsProps } from "@/components/sessions/exam/ExamFilterRows";
import { ExamFilterSheet } from "@/components/sessions/exam/ExamFilterSheet";
import { ExamSortSelect } from "@/components/sessions/exam/ExamSortSelect";
import { SEARCH_MAX_LENGTH, type ExamSort } from "@/lib/sessions/exam-filters";

interface ExamFilterBarProps extends ExamFilterRowsProps {
  query: string;
  onQuery: (query: string) => void;
  sort: ExamSort;
  onSort: (sort: ExamSort) => void;
  /** Exams matching everything (for the sheet's "Voir N examens"). */
  shown: number;
}

/** Search + sort, then the filter rows (inline from md, in a bottom sheet below). */
export function ExamFilterBar({ query, onQuery, sort, onSort, shown, ...rows }: ExamFilterBarProps) {
  return (
    <section aria-label="Rechercher et filtrer les examens" className="grid gap-4 motion-safe:animate-rise-in">
      <div className="grid gap-2 md:flex md:items-center">
        <SearchField value={query} onChange={onQuery} />
        <div className="flex gap-2">
          <ExamFilterSheet {...rows} shown={shown} className="flex-1 md:hidden" />
          <ExamSortSelect value={sort} onChange={onSort} className="flex-1 md:w-56 md:flex-none" />
        </div>
      </div>
      <div className="hidden md:block">
        <ExamFilterRows {...rows} />
      </div>
    </section>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);

  // "/" focuses the search, unless the student is already typing somewhere
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      ref.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        ref={ref}
        type="search"
        value={value}
        maxLength={SEARCH_MAX_LENGTH}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"Rechercher : « oran 2023 », « rattrapage »…"}
        aria-label="Rechercher un examen (module, source, année, période, cours)"
        enterKeyHint="search"
        className="h-10 rounded-xl bg-card pr-10 pl-9"
      />
      {/* Hidden while typing: the browser's own clear button takes its place */}
      {value === "" && (
        <Kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 md:inline-flex" aria-hidden="true">
          /
        </Kbd>
      )}
    </div>
  );
}
