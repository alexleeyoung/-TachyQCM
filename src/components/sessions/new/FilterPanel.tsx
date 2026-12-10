"use client";

import { CircleX, EyeOff, Layers3, Star, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BuilderSection } from "@/components/sessions/new/BuilderSection";
import { YearHistogram } from "@/components/sessions/new/YearHistogram";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import type { QuestionKind } from "@/lib/question-types";
import {
  POOL_LABELS,
  QUESTION_KINDS,
  QUESTION_POOLS,
  SOURCE_KINDS,
  SOURCE_KIND_LABELS,
  yearsInRange,
  type Facets,
  type QuestionFilters,
  type QuestionPool,
  type SourceKind,
} from "@/lib/sessions/filters";
import { cn } from "@/lib/utils";

const ANY = "any";

const POOL_ICONS: Record<QuestionPool, LucideIcon> = { ALL: Layers3, UNSEEN: EyeOff, MISTAKES: CircleX, FAVORITES: Star };

/** Shared look of the filter tags: outlined, filled with a soft tint when on. */
const TAG =
  "h-9 rounded-full border bg-background px-3 data-[state=on]:border-primary/50 data-[state=on]:bg-primary/8 data-[state=on]:text-foreground dark:bg-input/20 dark:data-[state=on]:bg-primary/12";

interface FilterPanelProps {
  filters: QuestionFilters;
  facets: Facets;
  examYears: number[];
  /** Exam kinds present in the faculty year. */
  examKinds: SourceKind[];
  onPool: (pool: QuestionPool) => void;
  onTypes: (types: QuestionKind[]) => void;
  onYearFrom: (year: number | null) => void;
  onYearTo: (year: number | null) => void;
  onPickYear: (year: number) => void;
  onSources: (kinds: SourceKind[]) => void;
}

export function FilterPanel(props: FilterPanelProps) {
  const { filters, facets, examYears } = props;
  const rangeYears = yearsInRange(examYears, filters.yearFrom, filters.yearTo);
  return (
    <BuilderSection step={3} title="Filtres" description="Sans choix, tout est inclus. Plusieurs choix s'additionnent.">
      <div className="grid gap-5">
        <FilterRow label="Questions">
          <ToggleGroup
            type="single"
            value={filters.pool}
            onValueChange={(v) => v && props.onPool(v as QuestionPool)}
            className="flex-wrap"
            aria-label="Quelles questions"
          >
            {QUESTION_POOLS.map((pool) => {
              const Icon = POOL_ICONS[pool];
              return (
                <ToggleGroupItem key={pool} value={pool} className={TAG}>
                  <Icon aria-hidden="true" className={cn(pool === "MISTAKES" && "text-wrong", pool === "FAVORITES" && "text-qroc")} />
                  {POOL_LABELS[pool]}
                  <Count value={facets.byPool.get(pool) ?? 0} />
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </FilterRow>

        <FilterRow label="Type">
          <ToggleGroup
            type="multiple"
            value={filters.types}
            onValueChange={(v) => props.onTypes(v as QuestionKind[])}
            className="flex-wrap"
            aria-label="Types de questions"
          >
            {QUESTION_KINDS.map((kind) => {
              const meta = TYPE_FILTER_META[kind];
              return (
                <ToggleGroupItem key={kind} value={kind} className={TAG}>
                  <meta.icon aria-hidden="true" className={meta.text} />
                  {meta.label}
                  <Count value={facets.byType.get(kind) ?? 0} />
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </FilterRow>

        <FilterRow label="Années">
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <YearSelect label="De" placeholder="Depuis" years={examYears} value={filters.yearFrom} onChange={props.onYearFrom} disabledWhen={(y) => filters.yearTo !== null && y > filters.yearTo} />
              <YearSelect label="À" placeholder="Jusqu'à" years={examYears} value={filters.yearTo} onChange={props.onYearTo} disabledWhen={(y) => filters.yearFrom !== null && y < filters.yearFrom} />
            </div>
            {/* Only the chosen range: a bar per year between Depuis and Jusqu'à */}
            {rangeYears.length > 1 && (
              <YearHistogram
                years={rangeYears}
                counts={facets.byYear}
                from={filters.yearFrom}
                to={filters.yearTo}
                onPick={props.onPickYear}
              />
            )}
          </div>
        </FilterRow>

        {/* Only when the faculty year has both Externat and Résidanat exams (or a kind is already chosen) */}
        {(props.examKinds.length > 1 || filters.sourceKinds.length > 0) && (
          <FilterRow label="Type d'examen">
            <ToggleGroup
              type="multiple"
              value={filters.sourceKinds}
              onValueChange={(v) => props.onSources(v as SourceKind[])}
              className="flex-wrap"
              aria-label="Types d'examen"
            >
              {SOURCE_KINDS.map((kind) => (
                <ToggleGroupItem key={kind} value={kind} className={TAG}>
                  {SOURCE_KIND_LABELS[kind]}
                  <Count value={facets.bySource.get(kind) ?? 0} />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </FilterRow>
        )}
      </div>
    </BuilderSection>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 md:grid-cols-[6.5rem_minmax(0,1fr)] md:items-start md:gap-4">
      <p className="flex items-center text-sm font-medium md:h-9">{label}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Count({ value }: { value: number }) {
  return <span className="text-xs font-semibold text-muted-foreground tabular-nums">{value}</span>;
}

interface YearSelectProps {
  label: string;
  placeholder: string;
  years: number[];
  value: number | null;
  onChange: (year: number | null) => void;
  disabledWhen: (year: number) => boolean;
}

function YearSelect({ label, placeholder, years, value, onChange, disabledWhen }: YearSelectProps) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
      <span className="shrink-0">{label}</span>
      <Select value={value === null ? ANY : String(value)} onValueChange={(v) => onChange(v === ANY ? null : Number(v))}>
        <SelectTrigger className="h-9 w-full min-w-28 rounded-lg sm:w-32" aria-label={placeholder}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{placeholder} : toutes</SelectItem>
          {years.map((y) => (
            <SelectItem key={y} value={String(y)} disabled={disabledWhen(y)}>
              {y}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
