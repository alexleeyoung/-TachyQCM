"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { CourseStatRow, rateText } from "@/components/statistics/CourseStatRow";
import { CoverageLine } from "@/components/statistics/CoverageLine";
import { RateBar } from "@/components/statistics/RateBar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { plural } from "@/lib/format";
import { trainHref } from "@/lib/statistics";
import { cn } from "@/lib/utils";
import type { ModuleStat, ModuleStatistics } from "@/types/statistics";

/** "Par module": weakest first, each module opening its courses inline (several open at once). */
export function ModuleStatsList({ stats, yearSlug }: { stats: ModuleStatistics; yearSlug: string }) {
  return (
    <section aria-labelledby="stats-modules" className="grid gap-3 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="stats-modules" className="font-semibold">
          Par module
        </h2>
        <span className="text-xs text-muted-foreground">Du plus faible au plus fort · touche un module pour voir ses cours</span>
      </div>

      <ul className="grid divide-y">
        {stats.modules.map((module) => (
          <ModuleRow key={module.id} module={module} yearSlug={yearSlug} />
        ))}
      </ul>

      {stats.untouched.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Pas encore travaillé :{" "}
          {stats.untouched.map((m, i) => (
            <span key={m.id}>
              {i > 0 && ", "}
              <FacultyLink
                href={trainHref(yearSlug, m.courseIds)}
                className="underline-offset-4 hover:text-foreground hover:underline"
                aria-label={`S'entraîner sur ${m.name}`}
              >
                {m.name}
              </FacultyLink>{" "}
              ({plural(m.total, "question")})
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

function ModuleRow({ module, yearSlug }: { module: ModuleStat; yearSlug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
          <span className="grid min-w-0">
            <span className={cn("truncate font-semibold", module.fewAnswers && "text-muted-foreground")} title={module.name}>
              {module.name}
            </span>
            <span className="text-xs text-muted-foreground">
              {plural(module.answered, "réponse")} · {module.courses.length} cours
              {module.fewAnswers && <span className="text-qroc"> · peu de réponses</span>}
            </span>
            <CoverageLine seen={module.seen} total={module.total} className="mt-0.5" />
            <span className="sr-only">{rateText(module.answered, module.rate, module.fewAnswers)}</span>
          </span>
          <RateBar rate={module.rate} fewAnswers={module.fewAnswers} className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1" />
          <ChevronDown
            className={cn("col-start-2 row-start-1 size-4 text-muted-foreground transition-transform duration-200 sm:col-start-3", open && "rotate-180")}
            aria-hidden="true"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="mb-2 grid divide-y rounded-xl bg-muted/40 px-3">
            {module.courses.map((course) => (
              <CourseStatRow key={course.id} course={course} yearSlug={yearSlug} />
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}
