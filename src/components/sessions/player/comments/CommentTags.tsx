import { Award, BadgeCheck, History, Pin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { beforeCorrectionText, PINNED_TEXT } from "@/lib/comments/thread";

/** "Équipe TachyQCM": an admin, or a sub admin of the question's faculty (shown instead of the level). */
export function TeamBadge() {
  return (
    <Badge variant="outline" className="h-5 gap-1 border-primary/40 bg-primary/10 px-1.5 text-[11px] text-primary">
      <BadgeCheck className="size-3" aria-hidden="true" />
      Équipe TachyQCM
    </Badge>
  );
}

export function QuestionAuthorBadge() {
  return (
    <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
      Auteur de la question
    </Badge>
  );
}

/** "Contributeur", "Contributeur confirmé", "Référence" (comments part 4). */
export function ReputationTag({ label }: { label: string }) {
  return (
    <Badge variant="outline" className="h-5 gap-1 border-amber-500/40 bg-amber-500/10 px-1.5 text-[11px] text-amber-800 dark:text-amber-300">
      <Award className="size-3" aria-hidden="true" />
      {label}
    </Badge>
  );
}

/** Above the team's pinned comment, shown first whatever the sort. */
export function PinnedTag() {
  return (
    <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
      <Pin className="size-3.5 rotate-45" aria-hidden="true" />
      {PINNED_TEXT}
    </p>
  );
}

/** Grey tag: the comment may defend the old correct answer. */
export function BeforeCorrectionTag({ changedAt }: { changedAt: string }) {
  return (
    <p className="flex w-fit items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      <History className="size-3.5 shrink-0" aria-hidden="true" />
      {beforeCorrectionText(changedAt)}
    </p>
  );
}
