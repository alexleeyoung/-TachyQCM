"use client";

import { ChevronDown, Stethoscope } from "lucide-react";
import { useState } from "react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { QuestionImage } from "@/components/sessions/player/ImageViewer";
import { FormattedText } from "@/components/shared/FormattedText";
import { defaultImageAlt } from "@/lib/admin/content-image";
import type { CaseInfo } from "@/lib/sessions/map";
import { plainText } from "@/lib/text/format";
import { cn } from "@/lib/utils";

interface ClinicalCaseCardProps {
  statement: string;
  imageUrl: string | null;
  /** Screen-reader text of the image (null: "Image du cas clinique N"). */
  imageAlt?: string | null;
  info: CaseInfo;
  textClass: string;
}

/**
 * Shared statement of a clinical case, above each of its questions. Open on the
 * case's first question, then collapsed to one line (sticky under the top bar on mobile).
 */
export function ClinicalCaseCard({ statement, imageUrl, imageAlt = null, info, textClass }: ClinicalCaseCardProps) {
  const [open, setOpen] = useState(info.first);
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className={cn(
        "rounded-2xl border border-l-4 border-l-cas-clinique bg-card shadow-card",
        !open && "max-md:sticky max-md:top-[3.75rem] max-md:z-20",
      )}
    >
      <CollapsibleTrigger className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cas-clinique/12 text-cas-clinique">
          <Stethoscope className="size-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="eyebrow text-cas-clinique">Cas clinique {info.caseNumber}</span>
          <span className="truncate text-sm text-muted-foreground">
            {open ? `Question ${info.index} / ${info.total} du cas` : plainText(statement)}
          </span>
        </span>
        <CaseDots info={info} />
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")}
          aria-hidden="true"
        />
        <span className="sr-only">{open ? "Réduire l'énoncé du cas" : "Afficher l'énoncé du cas"}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-3 px-4 pb-4">
        <p className={cn("leading-relaxed text-pretty", textClass)}>
          <FormattedText text={statement} />
        </p>
        {imageUrl && <QuestionImage src={imageUrl} alt={imageAlt ?? defaultImageAlt("case", info.caseNumber)} />}
      </CollapsibleContent>
    </Collapsible>
  );
}

function CaseDots({ info }: { info: CaseInfo }) {
  return (
    <span className="hidden items-center gap-1 sm:flex" aria-hidden="true">
      {Array.from({ length: info.total }, (_, i) => (
        <span
          key={i}
          className={cn("size-1.5 rounded-full", i + 1 === info.index ? "w-4 bg-cas-clinique" : i + 1 < info.index ? "bg-cas-clinique/50" : "bg-muted-foreground/25")}
        />
      ))}
    </span>
  );
}
