"use client";

import { ChevronDown, CircleCheck, Stethoscope } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { QuestionImage } from "@/components/sessions/player/ImageViewer";
import { FormattedText } from "@/components/shared/FormattedText";
import { useMediaQuery } from "@/hooks/use-media-query";
import { defaultImageAlt } from "@/lib/admin/content-image";
import type { CaseProgress } from "@/lib/sessions/case-view";
import { plural } from "@/lib/format";
import { plainText } from "@/lib/text/format";
import { cn } from "@/lib/utils";

interface CaseStatementCardProps {
  caseNumber: number;
  examLabel: string;
  statement: string;
  imageUrl: string | null;
  imageAlt: string | null;
  progress: CaseProgress;
  /** Practice corrected / review: "Cas corrigé · 4 / 6 justes". */
  showScore: boolean;
  textClass: string;
}

/**
 * The clinical case's statement, the main content of the case screen. Always open on
 * desktop; on phones it can be folded to one line, then sticks under the top bar.
 */
export function CaseStatementCard(props: CaseStatementCardProps) {
  const { caseNumber, examLabel, statement, imageUrl, imageAlt, progress, showScore, textClass } = props;
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [folded, setFolded] = useState(false);
  const open = isDesktop || !folded;
  const title = useRef<HTMLHeadingElement>(null);

  // Screen readers: move to the case when it appears
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => setFolded(!next)}
      className={cn(
        "min-w-0 rounded-2xl border border-l-4 border-l-cas-clinique bg-card shadow-card",
        !open && "max-md:sticky max-md:top-15 max-md:z-20",
      )}
    >
      <div className="flex items-start gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cas-clinique/12 text-cas-clinique">
          <Stethoscope className="size-4" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 ref={title} tabIndex={-1} className="eyebrow text-cas-clinique outline-none">
            Cas clinique {caseNumber}
          </h1>
          <p className="truncate text-xs text-muted-foreground">
            {examLabel} · {plural(progress.total, "question")} · {progress.answered} répondue{progress.answered > 1 ? "s" : ""}
          </p>
        </div>
        {!isDesktop && (
          <CollapsibleTrigger className="rounded-lg p-1.5 text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
            <span className="sr-only">{open ? "Réduire l'énoncé du cas" : "Afficher l'énoncé du cas"}</span>
          </CollapsibleTrigger>
        )}
      </div>
      {!open && <p className="truncate px-4 pt-1 pb-3 text-sm text-muted-foreground">{plainText(statement)}</p>}
      <CollapsibleContent className="grid gap-3 px-4 pt-3 pb-4 sm:px-6 sm:pb-6">
        <p className={cn("leading-relaxed font-medium text-pretty", textClass)}>
          <FormattedText text={statement} />
        </p>
        {imageUrl && <QuestionImage src={imageUrl} alt={imageAlt ?? defaultImageAlt("case", caseNumber)} />}
        {showScore && <CaseScore progress={progress} />}
      </CollapsibleContent>
    </Collapsible>
  );
}

function CaseScore({ progress }: { progress: CaseProgress }) {
  const graded = progress.corrected - progress.pending;
  return (
    <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-muted/50 px-3 py-2 text-sm motion-safe:animate-rise-in">
      <CircleCheck className="size-4 text-correct" aria-hidden="true" />
      <span className="font-semibold">Cas corrigé</span>
      <span className="tabular-nums">
        · {progress.correct} / {graded} juste{progress.correct > 1 ? "s" : ""}
      </span>
      {progress.pending > 0 && <span className="text-muted-foreground">· {progress.pending} QROC à auto-évaluer</span>}
    </p>
  );
}
