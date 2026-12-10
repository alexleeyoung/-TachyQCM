"use client";

import { ListChecks } from "lucide-react";
import { useState } from "react";

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { BuilderSection } from "@/components/sessions/new/BuilderSection";
import { CoursePanel } from "@/components/sessions/new/CoursePanel";
import { CourseSheet, CourseStepSummary } from "@/components/sessions/new/CourseSheet";
import { plural } from "@/lib/format";
import type { BuilderModule } from "@/types/session";

interface CoursePickerProps {
  modules: BuilderModule[];
  /** Index of each module in the year (for its color). */
  moduleIndex: Map<string, number>;
  openModuleIds: string[];
  selected: string[];
  /** Matching questions per course under the current filters. */
  counts: Map<string, number>;
  /** Courses where the student answered at least one question. */
  seen: Set<string>;
  /** Questions of the current selection (the counter's number). */
  total: number;
  onToggle: (courseId: string) => void;
  onSetCourses: (courseIds: string[]) => void;
}

export function CoursePicker(props: CoursePickerProps) {
  const { modules, openModuleIds, selected, total } = props;
  const [sheetOpen, setSheetOpen] = useState(false);
  const open = openModuleIds.map((id) => modules.find((m) => m.id === id)).filter((m): m is BuilderModule => Boolean(m));
  const openCourses = open.flatMap((m) => m.courses);
  const picked = openCourses.filter((c) => selected.includes(c.id));

  const panel = {
    modules: open,
    moduleIndex: props.moduleIndex,
    selected,
    counts: props.counts,
    seen: props.seen,
    onToggle: props.onToggle,
    onSetCourses: props.onSetCourses,
  };

  return (
    <BuilderSection
      step={2}
      title="Cours"
      description="Chaque cours choisi apparaît aussitôt dans « Ma sélection »."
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
        <>
          <div className="hidden gap-2 md:grid">
            <CoursePanel {...panel} shortcut listClassName="max-h-[28rem]" />
            <SelectionLine picked={picked.length} total={openCourses.length} questions={total} />
          </div>
          <div className="md:hidden">
            <CourseStepSummary picked={picked} courseTotal={openCourses.length} moduleCount={open.length} questions={total} onOpen={() => setSheetOpen(true)} />
            <CourseSheet open={sheetOpen} onOpenChange={setSheetOpen} picked={picked.length} questions={total}>
              <CoursePanel {...panel} className="flex-1" listClassName="flex-1" />
            </CourseSheet>
          </div>
        </>
      )}
    </BuilderSection>
  );
}

function SelectionLine({ picked, total, questions }: { picked: number; total: number; questions: number }) {
  return (
    <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
      <span className="font-medium text-foreground">
        {picked} cours choisi{picked > 1 ? "s" : ""}
      </span>{" "}
      sur {total}
      {picked > 0 && ` · ${plural(questions, "question")}`}
    </p>
  );
}
