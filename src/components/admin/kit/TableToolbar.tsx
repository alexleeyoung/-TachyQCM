"use client";

import { ListFilter, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useTableParams } from "@/components/admin/kit/use-table-params";
import { Spinner } from "@/components/shared/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";

export interface ToolbarFilter {
  /** URL key ("kind"). */
  key: string;
  label: string;
  options: { value: string; label: string; count?: number }[];
}

interface TableToolbarProps {
  searchLabel: string;
  searchPlaceholder: string;
  filters?: ToolbarFilter[];
  sorts?: { value: string; label: string }[];
  defaultSort?: string;
  /** Other URL keys the page filters on (e.g. dates): "Tout effacer" clears them too. */
  extraKeys?: string[];
  /** Extra controls after the filter popovers (e.g. a date range). */
  children?: React.ReactNode;
  /** Search on its own line, filters below (many filters would squeeze it). */
  stacked?: boolean;
}

/** Search (150 ms debounce, "/" shortcut), filter popovers with counts, sort, active chips. All in the URL. */
export function TableToolbar({ searchLabel, searchPlaceholder, filters = [], sorts = [], defaultSort, extraKeys = [], children, stacked = false }: TableToolbarProps) {
  const { searchParams, setParams, listParam, pending } = useTableParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const debounced = useDebouncedValue(query, 150);

  // Push the debounced search to the URL (only when it differs, so back / forward don't loop)
  useEffect(() => {
    if (debounced.trim() !== urlQuery) setParams({ q: debounced.trim() || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed value drives this
  }, [debounced]);

  const active = filters.flatMap((f) =>
    listParam(f.key).flatMap((value) => {
      const option = f.options.find((o) => o.value === value);
      return option ? [{ key: f.key, value, label: `${f.label} : ${option.label}` }] : [];
    }),
  );

  function toggle(key: string, value: string) {
    const current = listParam(key);
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    setParams({ [key]: next.join(",") || null });
  }

  function clearAll() {
    setQuery("");
    setParams({ q: null, ...Object.fromEntries([...filters.map((f) => f.key), ...extraKeys].map((key) => [key, null])) });
  }

  const extraActive = extraKeys.some((key) => searchParams.get(key));

  return (
    <div className="grid gap-3">
      <div className={cn("flex flex-col gap-2", !stacked && "md:flex-row md:items-center")}>
        <SearchInput label={searchLabel} placeholder={searchPlaceholder} value={query} onChange={setQuery} />
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((filter) => (
            <FilterPopover key={filter.key} filter={filter} selected={listParam(filter.key)} onToggle={(v) => toggle(filter.key, v)} />
          ))}
          {children}
          {sorts.length > 0 && (
            <Select value={searchParams.get("sort") ?? defaultSort} onValueChange={(v) => setParams({ sort: v === defaultSort ? null : v })}>
              <SelectTrigger className="h-9 w-full rounded-lg bg-card sm:w-48" aria-label="Trier">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sorts.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {pending && <Spinner className="size-4 text-muted-foreground" />}
        </div>
      </div>
      {(active.length > 0 || urlQuery || extraActive) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Filtres actifs :</span>
          {urlQuery && <RemovableChip label={`« ${urlQuery} »`} onRemove={() => { setQuery(""); setParams({ q: null }); }} />}
          {active.map((chip) => (
            <RemovableChip key={`${chip.key}-${chip.value}`} label={chip.label} onRemove={() => toggle(chip.key, chip.value)} />
          ))}
          <Button variant="link" size="sm" className="h-auto px-1" onClick={clearAll}>
            Tout effacer
          </Button>
        </div>
      )}
    </div>
  );
}

function SearchInput({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);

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
        maxLength={100}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        enterKeyHint="search"
        className="h-9 rounded-lg bg-card pr-10 pl-9"
      />
      {value === "" && (
        <Kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 md:inline-flex" aria-hidden="true">
          /
        </Kbd>
      )}
    </div>
  );
}

function FilterPopover({ filter, selected, onToggle }: { filter: ToolbarFilter; selected: string[]; onToggle: (value: string) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 rounded-lg bg-card">
          <ListFilter aria-hidden="true" /> {filter.label}
          {selected.length > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-5 min-w-5 px-1 tabular-nums">
              {selected.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 w-64 overflow-y-auto p-1">
        <fieldset>
          <legend className="sr-only">{filter.label}</legend>
          {filter.options.map((option) => (
            <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
              <Checkbox checked={selected.includes(option.value)} onCheckedChange={() => onToggle(option.value)} />
              <span className="flex-1">{option.label}</span>
              {option.count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{option.count}</span>}
            </label>
          ))}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}

function RemovableChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Badge variant="secondary" className="h-7 gap-1 rounded-full pr-1 pl-2.5 font-normal">
      {label}
      <button type="button" onClick={onRemove} className="rounded-full p-0.5 hover:bg-foreground/10" aria-label={`Retirer ${label}`}>
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </Badge>
  );
}
