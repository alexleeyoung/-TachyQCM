"use client";

import { ArrowDownUp, ChevronDown, History, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition as startAction, useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { toast } from "sonner";

import { deleteSessionAction, renameSessionAction } from "@/actions/session-history";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useFaculty, useFacultyPath } from "@/components/faculty/FacultyProvider";
import { HistoryCard } from "@/components/sessions/history/HistoryCard";
import { HistoryFilterRows } from "@/components/sessions/history/HistoryFilterRows";
import { HistoryPagination } from "@/components/sessions/history/HistoryPagination";
import { usePendingTransition } from "@/components/shared/PendingProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { plural } from "@/lib/format";
import { searchTerms } from "@/lib/sessions/exam-filters";
import { cn } from "@/lib/utils";
import {
  HISTORY_SEARCH_MAX,
  HISTORY_SORTS,
  SORT_LABELS,
  STATUS_FILTER_LABELS,
  clearHistoryFilters,
  historyPath,
  historyStateToSearch,
  isHistoryFiltered,
  mixLabels,
  type HistoryRelax,
} from "@/lib/sessions/history";
import type { HistoryMode, HistoryPage, HistorySession, HistorySort, HistoryState } from "@/types/session-history";

type CardChange = { type: "rename"; id: string; name: string } | { type: "remove"; id: string };

function applyChange(sessions: HistorySession[], change: CardChange): HistorySession[] {
  if (change.type === "remove") return sessions.filter((s) => s.id !== change.id);
  return sessions.map((s) => (s.id === change.id ? { ...s, name: change.name } : s));
}

interface SessionHistoryViewProps {
  /** Sessions par questions (default) or par examen. */
  mode?: HistoryMode;
  data: HistoryPage;
  state: HistoryState;
  relax: HistoryRelax[];
  yearSlug: string | null;
  /** Server time (relative dates). */
  now: number;
}

/** "Anciennes sessions": filters in the URL, read by the server; the list dims while the next page loads. */
export function SessionHistoryView({ mode = "qcm", data, state, relax, yearSlug, now }: SessionHistoryViewProps) {
  const router = useRouter();
  const path = useFacultyPath();
  const { slug } = useFaculty();
  const { startTransition } = usePendingTransition();
  const [shown, setShown] = useOptimistic(state);
  // Rename / delete show at once; the server's list replaces them (or puts them back on a refusal)
  const [sessions, changeSessions] = useOptimistic(data.sessions, applyChange);
  const [query, setQuery] = useState(state.query);
  const debounced = useDebouncedValue(query, 250);
  const terms = useMemo(() => searchTerms(state.query), [state.query]);
  // Modules, composition and status stay folded unless one of them is already chosen
  const [advanced, setAdvanced] = useState(() => activeCount(state) > 0);

  const hrefOf = (next: HistoryState) => path(`${historyPath(mode)}${historyStateToSearch(yearSlug, next, mode)}`);

  function go(next: HistoryState) {
    startTransition(() => {
      setShown(next);
      router.replace(hrefOf(next), { scroll: false });
    });
  }

  /** Any filter change goes back to page 1. */
  function change(patch: Partial<HistoryState>) {
    go({ ...shown, ...patch, page: 1 });
  }

  // The search box navigates once typing pauses
  const lastSent = useRef(state.query);
  useEffect(() => {
    if (debounced.trim() === lastSent.current.trim()) return;
    lastSent.current = debounced;
    go({ ...shown, query: debounced, page: 1 });
    // Only a new debounced value navigates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  /** Navigates to `next`, keeping the search box in step when the search changes. */
  function goWithQuery(next: HistoryState) {
    setQuery(next.query);
    lastSent.current = next.query;
    go(next);
  }

  const clearAll = () => goWithQuery(clearHistoryFilters(shown));

  function rename(session: HistorySession, name: string) {
    startAction(async () => {
      changeSessions({ type: "rename", id: session.id, name });
      const result = await renameSessionAction({ facultySlug: slug, sessionId: session.id, name, expectedName: session.name });
      if (result.success) toast.success(`Session renommée : « ${result.data.name} »`);
      else toast.error(result.error);
    });
  }

  function remove(session: HistorySession) {
    const lastOnPage = data.sessions.length === 1 && data.page > 1;
    startAction(async () => {
      changeSessions({ type: "remove", id: session.id });
      const result = await deleteSessionAction({ facultySlug: slug, sessionId: session.id });
      if (!result.success) return void toast.error(result.error);
      toast.success("Session supprimée");
      // The page is now empty: go back one page
      if (lastOnPage) startAction(() => router.replace(hrefOf({ ...state, page: data.page - 1 }), { scroll: false }));
    });
  }

  if (data.totalAll === 0) return <HistoryEmpty mode={mode} yearSlug={yearSlug} />;

  const filtered = isHistoryFiltered(state);
  const rowsProps = { mode, state: shown, facets: data.facets, modules: data.modules, onChange: change };

  return (
    <div className="grid min-w-0 gap-5">
      <section aria-label="Filtrer les sessions" className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card">
        <div className="flex gap-2">
          <SearchField mode={mode} value={query} onChange={setQuery} />
          <SortSelect value={shown.sort} onChange={(sort) => change({ sort })} />
        </div>
        <div className="grid gap-3">
          <Button
            variant="link"
            size="sm"
            className="h-auto justify-self-start p-0"
            aria-expanded={advanced}
            aria-controls="history-advanced-filters"
            onClick={() => setAdvanced((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" />
            {advanced ? "Masquer les filtres avancés" : "Filtres avancés"}
            {activeCount(shown) > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
                {activeCount(shown)}
                <span className="sr-only"> actifs</span>
              </span>
            )}
            <ChevronDown className={cn("transition-transform duration-150", advanced && "rotate-180")} aria-hidden="true" />
          </Button>
          {advanced && (
            <div id="history-advanced-filters">
              <HistoryFilterRows {...rowsProps} />
            </div>
          )}
        </div>
      </section>

      <ActiveChips
        mode={mode}
        state={shown}
        modules={data.modules}
        combos={data.facets.combos}
        total={data.total}
        filtered={filtered}
        onChange={change}
        onClearQuery={() => goWithQuery({ ...shown, query: "", page: 1 })}
        onClear={clearAll}
      />

      {sessions.length === 0 && data.sessions.length === 0 ? (
        <NoMatch relax={relax} onRelax={goWithQuery} onClear={clearAll} />
      ) : (
        <ul className="grid gap-3" aria-label="Mes anciennes sessions">
          {sessions.map((session) => (
            <HistoryCard
              key={session.id}
              session={session}
              terms={terms}
              now={now}
              yearSlug={yearSlug}
              onRename={(name) => rename(session, name)}
              onDelete={() => remove(session)}
            />
          ))}
        </ul>
      )}

      <HistoryPagination page={data.page} pageCount={data.pageCount} hrefOf={(page) => hrefOf({ ...state, page })} />
    </div>
  );
}

function activeCount(state: HistoryState): number {
  return state.moduleIds.length + state.combos.length + state.statuses.length + (state.mix ? 1 : 0);
}

interface ActiveChipsProps {
  mode: HistoryMode;
  state: HistoryState;
  modules: HistoryPage["modules"];
  combos: HistoryPage["facets"]["combos"];
  total: number;
  filtered: boolean;
  onChange: (patch: Partial<HistoryState>) => void;
  onClearQuery: () => void;
  onClear: () => void;
}

/** "42 sessions" and one removable chip per active filter, then "Tout effacer". */
function ActiveChips({ mode, state, modules, combos, total, filtered, onChange, onClearQuery, onClear }: ActiveChipsProps) {
  const chips: { key: string; label: string; remove: () => void }[] = [];
  const query = state.query.trim();
  if (query) chips.push({ key: "q", label: `Recherche : ${query}`, remove: onClearQuery });
  for (const id of state.moduleIds) {
    const name = modules.find((m) => m.id === id)?.name ?? id;
    chips.push({ key: `m-${id}`, label: name, remove: () => onChange({ moduleIds: state.moduleIds.filter((m) => m !== id) }) });
  }
  if (state.mix) chips.push({ key: "mix", label: mixLabels(mode)[state.mix], remove: () => onChange({ mix: null, combos: [] }) });
  for (const key of state.combos) {
    const label = combos.find((c) => c.key === key)?.label ?? key;
    chips.push({ key: `c-${key}`, label, remove: () => onChange({ combos: state.combos.filter((c) => c !== key) }) });
  }
  for (const s of state.statuses) {
    chips.push({ key: `s-${s}`, label: STATUS_FILTER_LABELS[s], remove: () => onChange({ statuses: state.statuses.filter((v) => v !== s) }) });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
      <span className="font-medium tabular-nums">{plural(total, "session")}</span>
      {chips.map((chip) => (
        <Button
          key={chip.key}
          variant="secondary"
          size="sm"
          className="h-7 max-w-full gap-1 rounded-full px-2.5"
          onClick={chip.remove}
          aria-label={`Retirer le filtre ${chip.label}`}
        >
          <span className="truncate">{chip.label}</span>
          <X aria-hidden="true" />
        </Button>
      ))}
      {filtered && (
        <Button variant="link" size="sm" className="h-auto p-0" onClick={onClear}>
          Tout effacer
        </Button>
      )}
    </div>
  );
}

function SortSelect({ value, onChange }: { value: HistorySort; onChange: (sort: HistorySort) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as HistorySort)}>
      <SelectTrigger className="h-10 shrink-0 rounded-xl bg-card" aria-label="Trier les sessions">
        <ArrowDownUp className="text-muted-foreground" aria-hidden="true" />
        <span className="max-md:sr-only">
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {HISTORY_SORTS.map((sort) => (
          <SelectItem key={sort} value={sort}>
            {SORT_LABELS[sort]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SearchField({ mode, value, onChange }: { mode: HistoryMode; value: string; onChange: (value: string) => void }) {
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
        maxLength={HISTORY_SEARCH_MAX}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange("")}
        placeholder="Rechercher…"
        aria-label={
          mode === "exam"
            ? "Rechercher une session (nom, module, année, période)"
            : "Rechercher une session (nom, module, cours)"
        }
        enterKeyHint="search"
        className="h-10 rounded-xl bg-card pr-10 pl-9"
      />
      {value === "" && (
        <Kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 md:inline-flex" aria-hidden="true">
          /
        </Kbd>
      )}
    </div>
  );
}

function NoMatch({ relax, onRelax, onClear }: { relax: HistoryRelax[]; onRelax: (state: HistoryState) => void; onClear: () => void }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center">
      <p className="font-medium">Aucune session ne correspond</p>
      <div className="flex flex-wrap justify-center gap-2">
        {relax.map((r) => (
          <Button key={r.label} variant="outline" size="sm" className="rounded-xl" onClick={() => onRelax(r.state)}>
            {r.label}
          </Button>
        ))}
        <Button variant="ghost" size="sm" className="rounded-xl" onClick={onClear}>
          Tout effacer
        </Button>
      </div>
    </div>
  );
}

const EMPTY_TEXT: Record<HistoryMode, { title: string; text: string; button: string; builder: string; icon: string }> = {
  qcm: {
    title: "Tu n'as pas encore de session par questions",
    text: "Choisis tes modules et tes cours : tes sessions apparaîtront ici pour les reprendre ou les revoir.",
    button: "Créer une session",
    builder: "/sessions/new/qcm",
    icon: "text-qcm",
  },
  exam: {
    title: "Tu n'as pas encore de session par examen",
    text: "Choisis un ou plusieurs examens : tes sessions apparaîtront ici pour les reprendre ou les revoir.",
    button: "Choisir des examens",
    builder: "/sessions/new/exam",
    icon: "text-qcs",
  },
};

export function HistoryEmpty({ mode = "qcm", yearSlug }: { mode?: HistoryMode; yearSlug: string | null }) {
  const t = EMPTY_TEXT[mode];
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
      <History className={cn("size-8", t.icon)} aria-hidden="true" />
      <h2 className="text-lg font-semibold">{t.title}</h2>
      <p className="max-w-sm text-sm text-pretty text-muted-foreground">{t.text}</p>
      <Button asChild className="rounded-xl">
        <FacultyLink href={`${t.builder}${yearSlug ? `?year=${yearSlug}` : ""}`}>
          <Plus aria-hidden="true" /> {t.button}
        </FacultyLink>
      </Button>
    </div>
  );
}
