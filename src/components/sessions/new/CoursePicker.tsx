"use client";

import { Check, Flame, ListChecks, Search, Target } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BuilderSection } from "@/components/sessions/new/BuilderSection";
import { moduleDot } from "@/components/sessions/new/module-style";
import { masteryLevel, type MasteryLevel } from "@/lib/sessions/insights";
import { cn } from "@/lib/utils";
import type { BuilderCourse, BuilderModule } from "@/types/session";

/** Search field from this many courses in the opened modules. */
const SEARCH_FROM = 15;

const MASTERY_DOT: Record<MasteryLevel, string> = { low: "bg-wrong", medium: "bg-qroc", high: "bg-correct" };

/** Accent- and case-insensitive ("hepat" finds "Hépatites"). */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

interface CoursePickerProps {
  modules: BuilderModule[];
  /** Index of each module in the year (for its color). */
  moduleIndex: Map<string, number>;
  openModuleIds: string[];
  selected: string[];
  /** Matching questions per course under the current filters. */
  counts: Map<string, number>;
  canPickWeak: boolean;
  onToggle: (courseId: string) => void;
  onSetModule: (moduleId: string, all: boolean) => void;
  onPickWeak: () => void;
}

export function CoursePicker(props: CoursePickerProps) {
  const { modules, moduleIndex, openModuleIds, selected, counts, canPickWeak, onToggle, onSetModule, onPickWeak } = props;
  const [query, setQuery] = useState("");
  const open = openModuleIds.map((id) => modules.find((m) => m.id === id)).filter((m): m is BuilderModule => Boolean(m));
  const courseTotal = open.reduce((n, m) => n + m.courses.length, 0);
  const needle = courseTotal > SEARCH_FROM ? normalize(query.trim()) : "";

  return (
    <BuilderSection
      step={2}
      title="Cours"
      description="Chaque cours choisi apparaît aussitôt dans « Ma sélection »."
      action={
        <Button variant="outline" size="sm" className="rounded-lg" onClick={onPickWeak} disabled={!canPickWeak}>
          <Target className="text-wrong" aria-hidden="true" />
          Mes cours faibles
        </Button>
      }
    >
      {open.length === 0 ? (
        <Empty className="border border-dashed py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListChecks />
            </EmptyMedia>
            <EmptyTitle>Choisis d&apos;abord un module</EmptyTitle>
            <EmptyDescription>Ses cours s&apos;afficheront ici, aucun n&apos;est coché au départ.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-5">
          {courseTotal > SEARCH_FROM && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un cours…"
                aria-label="Rechercher un cours"
                className="h-10 rounded-xl pl-9"
              />
            </div>
          )}
          {open.map((module) => (
            <ModuleCourses
              key={module.id}
              module={module}
              dot={moduleDot(moduleIndex.get(module.id) ?? 0)}
              courses={needle ? module.courses.filter((c) => normalize(c.name).includes(needle)) : module.courses}
              selected={selected}
              counts={counts}
              onToggle={onToggle}
              onSetModule={onSetModule}
            />
          ))}
        </div>
      )}
    </BuilderSection>
  );
}

interface ModuleCoursesProps {
  module: BuilderModule;
  dot: string;
  courses: BuilderCourse[];
  selected: string[];
  counts: Map<string, number>;
  onToggle: (courseId: string) => void;
  onSetModule: (moduleId: string, all: boolean) => void;
}

function ModuleCourses({ module, dot, courses, selected, counts, onToggle, onSetModule }: ModuleCoursesProps) {
  const picked = module.courses.filter((c) => selected.includes(c.id)).length;
  return (
    <section aria-label={module.name} className="grid gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
          <span className="truncate">{module.name}</span>
          <span className="font-normal text-muted-foreground tabular-nums">
            {picked}/{module.courses.length}
          </span>
        </h3>
        <div className="flex shrink-0 items-center text-xs">
          <Button variant="link" size="xs" className="px-1.5" onClick={() => onSetModule(module.id, true)} disabled={picked === module.courses.length}>
            Tout
          </Button>
          <span className="text-muted-foreground" aria-hidden="true">·</span>
          <Button variant="link" size="xs" className="px-1.5" onClick={() => onSetModule(module.id, false)} disabled={picked === 0}>
            Aucun
          </Button>
        </div>
      </div>
      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun cours ne correspond à la recherche.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseChip
                course={course}
                count={counts.get(course.id) ?? 0}
                selected={selected.includes(course.id)}
                onToggle={() => onToggle(course.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface CourseChipProps {
  course: BuilderCourse;
  count: number;
  selected: boolean;
  onToggle: () => void;
}

function CourseChip({ course, count, selected, onToggle }: CourseChipProps) {
  const level = course.mastery ? masteryLevel(course.mastery.rate) : null;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={cn(
        "inline-flex h-9 max-w-full items-center gap-2 rounded-full border bg-background pr-2 pl-3 text-sm font-medium transition-[border-color,background-color,color,opacity] duration-150 outline-none hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/20",
        selected && "border-primary/50 bg-primary/8 text-foreground hover:border-primary/70 dark:bg-primary/12",
        count === 0 && !selected && "text-muted-foreground opacity-60",
      )}
    >
      {selected && <Check className="-ml-0.5 size-3.5 shrink-0 text-primary motion-safe:animate-pop-in" strokeWidth={3} aria-hidden="true" />}
      {level && course.mastery && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={cn("size-2 shrink-0 rounded-full", MASTERY_DOT[level])}>
              <span className="sr-only">
                {course.mastery.rate} % de réussite sur {course.mastery.answered} réponses
              </span>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {course.mastery.rate} % de réussite · {course.mastery.answered} réponses
          </TooltipContent>
        </Tooltip>
      )}
      <span className="truncate">{course.name}</span>
      {course.hot && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex shrink-0 text-qroc">
              <Flame className="size-3.5" aria-hidden="true" />
              <span className="sr-only">Souvent tombé</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>Souvent tombé aux examens</TooltipContent>
        </Tooltip>
      )}
      <span
        className={cn(
          "min-w-6 rounded-full bg-muted px-1.5 py-0.5 text-center text-xs font-semibold text-muted-foreground tabular-nums",
          selected && "bg-primary/12 text-primary",
        )}
      >
        {count}
      </span>
    </button>
  );
}
