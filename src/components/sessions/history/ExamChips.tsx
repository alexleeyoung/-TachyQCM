"use client";

import { ArrowRight, ChevronDown } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Highlight } from "@/components/sessions/exam/Highlight";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { examsSummary } from "@/lib/sessions/history";
import type { HistoryExamRef } from "@/types/session-history";

interface ExamChipsProps {
  exams: HistoryExamRef[];
  terms: string[];
  /** Year of the catalog links; null (locked session) = labels without links. */
  catalogYearSlug: string | null;
}

/** Catalog with this exam ticked (EH5). */
function catalogHref(examId: string, yearSlug: string): string {
  return `/sessions/new/exam?year=${encodeURIComponent(yearSlug)}&exams=${encodeURIComponent(examId)}`;
}

/** The session's exams: "Cardiologie 2024 · P2 · Externat", or "3 examens" + the first one + "+2" opening the ordered list. */
export function ExamChips({ exams, terms, catalogYearSlug }: ExamChipsProps) {
  if (exams.length === 0) return <span className="min-w-0 truncate">Aucun examen</span>;

  if (exams.length === 1) {
    const [exam] = exams;
    const label = <Highlight text={exam.label} terms={terms} />;
    return catalogYearSlug ? (
      <FacultyLink
        href={catalogHref(exam.id, catalogYearSlug)}
        className="min-w-0 truncate underline-offset-2 hover:underline"
        aria-label={`Voir ${exam.label} dans le catalogue des examens`}
      >
        {label}
      </FacultyLink>
    ) : (
      <span className="min-w-0 truncate">{label}</span>
    );
  }

  return (
    <>
      <Badge variant="secondary" className="shrink-0 bg-cas-clinique/10 text-cas-clinique">
        {exams.length} examens
      </Badge>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 items-center gap-1 text-left underline-offset-2 hover:underline"
            aria-label={`Voir les ${exams.length} examens de la session`}
          >
            <span className="min-w-0 truncate">
              <Highlight text={examsSummary(exams.map((e) => e.label))} terms={terms} />
            </span>
            <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-2">
          <p className="px-2 pt-1 pb-2 text-xs font-medium text-muted-foreground">Examens, dans l&apos;ordre de la session</p>
          <ol className="grid gap-0.5">
            {exams.map((exam, i) => (
              <li key={exam.id}>
                <ExamLine index={i + 1} exam={exam} terms={terms} catalogYearSlug={catalogYearSlug} />
              </li>
            ))}
          </ol>
        </PopoverContent>
      </Popover>
    </>
  );
}

function ExamLine({ index, exam, terms, catalogYearSlug }: { index: number; exam: HistoryExamRef } & Omit<ExamChipsProps, "exams">) {
  const content = (
    <>
      <span className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">{index}.</span>
      <span className="min-w-0 flex-1">
        <Highlight text={exam.label} terms={terms} />
      </span>
    </>
  );
  const className = "flex items-center gap-2 rounded-lg px-2 py-2 text-sm";
  if (!catalogYearSlug) return <div className={className}>{content}</div>;
  return (
    <FacultyLink
      href={catalogHref(exam.id, catalogYearSlug)}
      className={`${className} hover:bg-accent focus-visible:bg-accent`}
      aria-label={`Voir ${exam.label} dans le catalogue des examens`}
    >
      {content}
      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </FacultyLink>
  );
}
