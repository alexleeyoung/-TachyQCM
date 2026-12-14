"use client";

import { Search, SlidersHorizontal, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { createFavoritesSessionAction, favoriteDetailAction, removeFavoriteAction, restoreFavoriteAction } from "@/actions/favorites";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import type { DetailState } from "@/components/favorites/FavoriteDetailPanel";
import { FavoriteItem } from "@/components/favorites/FavoriteItem";
import { FacetChip } from "@/components/sessions/exam/FacetChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import {
  EMPTY_FAVORITES_FILTERS,
  FAVORITES_PAGE,
  FAVORITES_SEARCH_MAX,
  buildFavoritesIndex,
  computeFavoritesFacets,
  customizeHref,
  favoritesStateToSearch,
  filterFavorites,
  isFiltered,
  toggleValue,
  type FavoritesFilters,
} from "@/lib/favorites";
import { plural } from "@/lib/format";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { searchTerms } from "@/lib/sessions/exam-filters";
import { QUESTION_KINDS } from "@/lib/sessions/filters";
import type { FavoritesData, FavoriteRow } from "@/types/favorites";

interface FavoritesViewProps {
  data: FavoritesData;
  yearId: string;
  yearSlug: string;
  initial: FavoritesFilters;
  /** Server time (relative dates). */
  now: number;
}

/** The year's favorites: chips, search, list (opened inline), remove with "Annuler", revise. */
export function FavoritesView({ data, yearId, yearSlug, initial, now }: FavoritesViewProps) {
  const { slug } = useFaculty();
  const [rows, setRows] = useState(data.rows);
  const [filters, setFilters] = useState(initial);
  const [shown, setShown] = useState(FAVORITES_PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, DetailState>>({});
  const [creating, startCreate] = useTransition();
  const query = useDebouncedValue(filters.query, 150);
  const applied = useMemo(() => ({ ...filters, query }), [filters, query]);

  const index = useMemo(() => buildFavoritesIndex(rows), [rows]);
  const visible = useMemo(() => filterFavorites(rows, applied, index), [rows, applied, index]);
  const facets = useMemo(() => computeFavoritesFacets(rows, applied, index), [rows, applied, index]);
  const terms = useMemo(() => searchTerms(query), [query]);
  const kinds = QUESTION_KINDS.filter((k) => rows.some((r) => r.kind === k));
  const modules = data.modules.filter((m) => rows.some((r) => r.moduleId === m.id));

  // The URL keeps the filters (refresh, back), without a server round trip
  useEffect(() => {
    window.history.replaceState(window.history.state, "", favoritesStateToSearch(yearSlug, applied));
  }, [applied, yearSlug]);

  const loadDetail = useCallback(
    async (questionId: string) => {
      setDetails((d) => ({ ...d, [questionId]: { status: "loading" } }));
      const result = await favoriteDetailAction({ facultySlug: slug, questionId });
      setDetails((d) => ({
        ...d,
        [questionId]: result.success ? { status: "loaded", detail: result.data } : { status: "error", error: result.error },
      }));
    },
    [slug],
  );

  function toggleOpen(questionId: string) {
    if (openId === questionId) return setOpenId(null);
    setOpenId(questionId);
    if (!details[questionId] || details[questionId].status === "error") void loadDetail(questionId);
  }

  async function remove(row: FavoriteRow) {
    const at = rows.findIndex((r) => r.questionId === row.questionId);
    setRows((list) => list.filter((r) => r.questionId !== row.questionId));
    if (openId === row.questionId) setOpenId(null);
    const result = await removeFavoriteAction({ questionId: row.questionId });
    if (!result.success) {
      setRows((list) => insertAt(list, row, at));
      toast.error(result.error);
      return;
    }
    toast("Retiré des favoris", {
      duration: 5000,
      action: {
        label: "Annuler",
        onClick: async () => {
          setRows((list) => insertAt(list, row, at));
          const back = await restoreFavoriteAction({ questionId: row.questionId, createdAt: result.data.createdAt ?? row.createdAt });
          if (!back.success) {
            setRows((list) => list.filter((r) => r.questionId !== row.questionId));
            toast.error(back.error);
          }
        },
      },
    });
  }

  function revise() {
    startCreate(async () => {
      const result = await createFavoritesSessionAction({ yearId, moduleIds: applied.moduleIds, types: applied.types });
      // Success redirects to the player; only failures come back
      if (result && !result.success) toast.error(result.error);
    });
  }

  if (rows.length === 0) return <FavoritesEmpty yearSlug={yearSlug} />;

  const filtered = isFiltered(applied);
  return (
    <div className="grid min-w-0 gap-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-card">
        <p className="text-sm text-muted-foreground">
          <span className="text-2xl font-semibold text-foreground tabular-nums">{rows.length}</span>{" "}
          {rows.length > 1 ? "questions en favori" : "question en favori"}
          {data.truncated && " (les plus récentes)"}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" asChild className="gap-1.5 text-muted-foreground">
            <FacultyLink href={customizeHref(yearSlug, applied)}>
              <SlidersHorizontal aria-hidden="true" /> Personnaliser…
            </FacultyLink>
          </Button>
          <Button onClick={revise} loading={creating} disabled={visible.length === 0} className="rounded-xl">
            {filtered ? `Réviser ces ${plural(visible.length, "favori")}` : "Réviser mes favoris"}
          </Button>
        </div>
      </section>

      <section aria-label="Filtrer les favoris" className="grid gap-3">
        <SearchField value={filters.query} onChange={(q) => setFilters((f) => ({ ...f, query: q }))} />
        {modules.length > 1 && (
          <ChipRow label="Modules">
            {modules.map((m) => (
              <FacetChip
                key={m.id}
                unit="favoris"
                pressed={filters.moduleIds.includes(m.id)}
                count={facets.byModule.get(m.id) ?? 0}
                onClick={() => setFilters((f) => ({ ...f, moduleIds: toggleValue(f.moduleIds, m.id) }))}
              >
                {m.name}
              </FacetChip>
            ))}
          </ChipRow>
        )}
        {kinds.length > 1 && (
          <ChipRow label="Types">
            {kinds.map((k) => (
              <FacetChip
                key={k}
                unit="favoris"
                pressed={filters.types.includes(k)}
                count={facets.byType.get(k) ?? 0}
                onClick={() => setFilters((f) => ({ ...f, types: toggleValue(f.types, k) }))}
              >
                {TYPE_FILTER_META[k].label}
              </FacetChip>
            ))}
          </ChipRow>
        )}
        {filtered && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" role="status">
            {plural(visible.length, "favori")} sur {rows.length}
            <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setFilters(EMPTY_FAVORITES_FILTERS)}>
              Tout effacer
            </Button>
          </p>
        )}
      </section>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          Aucun favori ne correspond à ces filtres.
        </p>
      ) : (
        <ul className="grid gap-3" aria-label="Mes favoris">
          {visible.slice(0, shown).map((row) => (
            <FavoriteItem
              key={row.questionId}
              row={row}
              terms={terms}
              now={now}
              open={openId === row.questionId}
              detail={details[row.questionId]}
              onToggle={() => toggleOpen(row.questionId)}
              onRetry={() => void loadDetail(row.questionId)}
              onRemove={() => void remove(row)}
            />
          ))}
        </ul>
      )}
      {visible.length > shown && (
        <Button variant="outline" className="justify-self-center" onClick={() => setShown((n) => n + FAVORITES_PAGE)}>
          Voir plus ({visible.length - shown})
        </Button>
      )}
    </div>
  );
}

function insertAt(list: FavoriteRow[], row: FavoriteRow, at: number): FavoriteRow[] {
  if (list.some((r) => r.questionId === row.questionId)) return list;
  const next = [...list];
  next.splice(Math.min(Math.max(at, 0), next.length), 0, row);
  return next;
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible">
      {children}
    </div>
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
    <div className="relative min-w-0">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        ref={ref}
        type="search"
        value={value}
        maxLength={FAVORITES_SEARCH_MAX}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Rechercher dans mes favoris…"
        aria-label="Rechercher dans mes favoris (énoncé, cours, module, examen, note)"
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

export function FavoritesEmpty({ yearSlug }: { yearSlug: string }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
      <Star className="size-8 text-amber-500" aria-hidden="true" />
      <h2 className="text-lg font-semibold">Aucune question en favori pour l&apos;instant</h2>
      <p className="max-w-sm text-sm text-pretty text-muted-foreground">
        Pendant une session, touche ⭐ pour garder une question ici et la retravailler plus tard.
      </p>
      <Button asChild className="rounded-xl">
        <FacultyLink href={`/sessions/new/qcm?year=${yearSlug}`}>Créer une session</FacultyLink>
      </Button>
    </div>
  );
}
