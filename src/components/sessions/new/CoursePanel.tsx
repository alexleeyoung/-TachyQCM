"use client";

import { SearchX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CourseRow } from "@/components/sessions/new/CourseRow";
import { CoursePanelToolbar } from "@/components/sessions/new/CoursePanelToolbar";
import { moduleDot } from "@/components/sessions/new/module-style";
import {
  changedCount,
  DEFAULT_VIEW,
  matchesCourse,
  QUICK_FILTERS,
  SEARCH_FROM,
  setVisible,
  UNDO_FROM,
  visibleGroups,
  type CourseGroup,
  type CourseQuickFilter,
  type CourseView,
  type PickerContext,
} from "@/lib/sessions/course-picker";
import { searchTerms } from "@/lib/sessions/exam-filters";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BuilderModule } from "@/types/session";

export interface CoursePanelProps {
  /** Chosen modules, in the order they were chosen. */
  modules: BuilderModule[];
  moduleIndex: Map<string, number>;
  selected: string[];
  counts: Map<string, number>;
  seen: Set<string>;
  onToggle: (courseId: string) => void;
  onSetCourses: (courseIds: string[]) => void;
  /** Focus the search with "/" (the inline panel only). */
  shortcut?: boolean;
  /** Height rule of the scrolling list. */
  listClassName?: string;
  className?: string;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Search, quick filters and a fixed-height list of the chosen modules' courses. */
export function CoursePanel(props: CoursePanelProps) {
  const { modules, selected, counts, seen, onSetCourses } = props;
  const [view, setView] = useState<CourseView>(DEFAULT_VIEW);
  const searchRef = useRef<HTMLInputElement>(null);

  const ctx: PickerContext = useMemo(() => ({ counts, seen, selected: new Set(selected) }), [counts, seen, selected]);
  const groups = useMemo(() => visibleGroups(modules, view, ctx), [modules, view, ctx]);
  const quickCounts = useMemo(() => {
    const all = modules.flatMap((m) => m.courses);
    const entries = QUICK_FILTERS.map((q) => [q.key, all.filter((c) => matchesCourse(c, [], [q.key], ctx)).length] as const);
    return Object.fromEntries(entries) as Record<CourseQuickFilter, number>;
  }, [modules, ctx]);
  const courseTotal = modules.reduce((n, m) => n + m.courses.length, 0);
  const showSearch = courseTotal >= SEARCH_FROM;
  const terms = searchTerms(view.query);

  useEffect(() => {
    if (!props.shortcut || !showSearch) return;
    function onKey(e: KeyboardEvent) {
      const input = searchRef.current;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || !input?.offsetParent) return;
      e.preventDefault();
      input.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.shortcut, showSearch]);

  function setRows(ids: string[], on: boolean) {
    const changed = changedCount(selected, ids, on);
    if (changed === 0) return;
    const previous = selected;
    onSetCourses(setVisible(selected, ids, on));
    if (changed > UNDO_FROM) {
      toast(`${plural(changed, "cours")} ${on ? "ajouté" : "retiré"}${changed > 1 ? "s" : ""}`, {
        action: { label: "Annuler", onClick: () => onSetCourses(previous) },
        duration: 5000,
      });
    }
  }

  const visibleIds = groups.flatMap((g) => g.courses.map((c) => c.id));
  const grouped = modules.length > 1;

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-xl border bg-muted/30", props.className)}>
      <div className="grid gap-3 border-b bg-card/60 p-3">
        <CoursePanelToolbar
          view={view}
          showSearch={showSearch}
          quickCounts={quickCounts}
          searchRef={searchRef}
          showShortcut={Boolean(props.shortcut)}
          onQuery={(query) => setView({ ...view, query })}
          onQuick={(key) => setView({ ...view, quick: view.quick.includes(key) ? view.quick.filter((k) => k !== key) : [...view.quick, key] })}
          onSort={(sort) => setView({ ...view, sort })}
        />
        {!grouped && visibleIds.length > 0 && <RowsActions ids={visibleIds} selected={ctx.selected} onSet={setRows} />}
      </div>
      <div className={cn("min-h-0 overflow-y-auto overscroll-contain @container", props.listClassName)}>
        {groups.length === 0 ? (
          <NoCourseMatch
            hasQuery={terms.length > 0}
            hasQuick={view.quick.length > 0}
            onClearQuery={() => setView({ ...view, query: "" })}
            onClearQuick={() => setView({ ...view, quick: [] })}
          />
        ) : (
          groups.map((group) => (
            <CourseGroupList
              key={group.module.id}
              group={group}
              grouped={grouped}
              dot={moduleDot(props.moduleIndex.get(group.module.id) ?? 0)}
              ctx={ctx}
              terms={terms}
              onToggle={props.onToggle}
              onSet={setRows}
            />
          ))
        )}
      </div>
    </div>
  );
}

function RowsActions({ ids, selected, onSet }: { ids: string[]; selected: Set<string>; onSet: (ids: string[], on: boolean) => void }) {
  const picked = ids.filter((id) => selected.has(id)).length;
  return (
    <div className="-my-1 flex items-center justify-end text-xs">
      <Button variant="link" size="xs" className="px-1.5" onClick={() => onSet(ids, true)} disabled={picked === ids.length} aria-label={`Cocher les ${ids.length} cours affichés`}>
        Tout
      </Button>
      <span className="text-muted-foreground" aria-hidden="true">·</span>
      <Button variant="link" size="xs" className="px-1.5" onClick={() => onSet(ids, false)} disabled={picked === 0} aria-label="Décocher les cours affichés">
        Aucun
      </Button>
    </div>
  );
}

interface CourseGroupListProps {
  group: CourseGroup;
  /** "Tous" with several modules: a sticky module header above its rows. */
  grouped: boolean;
  dot: string;
  ctx: PickerContext;
  terms: string[];
  onToggle: (courseId: string) => void;
  onSet: (ids: string[], on: boolean) => void;
}

function CourseGroupList({ group, grouped, dot, ctx, terms, onToggle, onSet }: CourseGroupListProps) {
  const { module, courses } = group;
  const picked = module.courses.filter((c) => ctx.selected.has(c.id)).length;
  return (
    <section aria-label={module.name}>
      {grouped && (
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-card/95 px-3 py-1.5 backdrop-blur">
          <h3 className="flex min-w-0 items-center gap-2 text-xs font-semibold">
            <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
            <span className="truncate">{module.name}</span>
            <span className="font-normal text-muted-foreground tabular-nums">
              {picked}/{module.courses.length}
            </span>
          </h3>
          <RowsActions ids={courses.map((c) => c.id)} selected={ctx.selected} onSet={onSet} />
        </div>
      )}
      <ul className="grid gap-0.5 p-1.5 @2xl:grid-cols-2">
        {courses.map((course) => (
          <li key={course.id} className="min-w-0">
            <CourseRow
              course={course}
              count={ctx.counts.get(course.id) ?? 0}
              selected={ctx.selected.has(course.id)}
              terms={terms}
              onToggle={() => onToggle(course.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

interface NoCourseMatchProps {
  hasQuery: boolean;
  hasQuick: boolean;
  onClearQuery: () => void;
  onClearQuick: () => void;
}

function NoCourseMatch({ hasQuery, hasQuick, onClearQuery, onClearQuick }: NoCourseMatchProps) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
      <SearchX className="size-6 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">Aucun cours ne correspond</p>
      <div className="flex flex-wrap justify-center gap-2">
        {hasQuery && (
          <Button variant="outline" size="sm" className="rounded-lg" onClick={onClearQuery}>
            Effacer la recherche
          </Button>
        )}
        {hasQuick && (
          <Button variant="outline" size="sm" className="rounded-lg" onClick={onClearQuick}>
            Retirer les filtres
          </Button>
        )}
      </div>
    </div>
  );
}
