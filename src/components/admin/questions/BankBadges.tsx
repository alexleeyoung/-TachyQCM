"use client";

import { Copy, Flag, ImageIcon, NotebookPen } from "lucide-react";

import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { bankStatus } from "@/lib/admin/question-bank";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { cn } from "@/lib/utils";
import type { BankRow } from "@/types/admin-question-bank";

/** "QCM", or the type with the case color when the question belongs to a clinical case. */
export function QuestionTypeBadge({ type, inCase }: { type: BankRow["type"]; inCase: boolean }) {
  const meta = TYPE_FILTER_META[inCase ? "CAS_CLINIQUE" : type];
  return (
    <Badge variant="outline" className={cn("w-14 shrink-0 justify-center", meta.text)} title={inCase ? `${type} · cas clinique` : type}>
      {type}
    </Badge>
  );
}

const BADGE = { published: "published", draft: "draft", review: "inReview" } as const;

/** Publié / Brouillon / En relecture / Renvoyé; a sent-back question shows its comment on hover. */
export function BankStatusBadge({ row }: { row: Pick<BankRow, "status" | "reviewNote" | "ready"> }) {
  const status = bankStatus(row);
  if (status !== "sentBack") return <StatusBadge status={BADGE[status]} />;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="relative z-10 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <StatusBadge status="sentBack" />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs whitespace-pre-line">{row.reviewNote}</TooltipContent>
    </Tooltip>
  );
}

function Warning({ icon: Icon, label, className }: { icon: typeof Flag; label: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={cn("relative z-10 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring", className)} aria-label={label}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Small icons: no explanation, image, open reports, look-alike question. */
export function WarningIcons({ row }: { row: BankRow }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      {row.noExplanation && <Warning icon={NotebookPen} label="Sans explication" className="text-amber-600 dark:text-amber-400" />}
      {row.hasImage && <Warning icon={ImageIcon} label="Avec image" />}
      {row.openReports > 0 && (
        <Warning icon={Flag} label={row.openReports > 1 ? `${row.openReports} signalements ouverts` : "1 signalement ouvert"} className="text-wrong" />
      )}
      {row.hasSimilar && <Warning icon={Copy} label="Une question similaire existe dans ce module" className="text-qcs" />}
    </span>
  );
}
