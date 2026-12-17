"use client";

import { CircleCheck, CircleDashed, CircleX, Flag, Hourglass, RotateCcw } from "lucide-react";
import { useState } from "react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { RestartSessionDialog } from "@/components/sessions/history/SessionDialogs";
import { Button } from "@/components/ui/button";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { REVIEW_TAB_LABELS, answerLine, defaultReviewTab, reviewTabs, rowsOfTab } from "@/lib/sessions/session-stats";
import { cn } from "@/lib/utils";
import type { HistorySession, ReviewResult, ReviewRow, ReviewTab } from "@/types/session-history";

const PAGE = 30;

const RESULT_META: Record<ReviewResult, { icon: typeof CircleCheck; label: string; className: string }> = {
  correct: { icon: CircleCheck, label: "Juste", className: "text-correct" },
  wrong: { icon: CircleX, label: "Fausse", className: "text-wrong" },
  pending: { icon: Hourglass, label: "À auto-évaluer", className: "text-qroc" },
  unanswered: { icon: CircleDashed, label: "Non répondue", className: "text-muted-foreground" },
  hidden: { icon: CircleDashed, label: "Répondue", className: "text-muted-foreground" },
};

interface ReviewQuestionsListProps {
  session: HistorySession;
  rows: ReviewRow[];
  scoreVisible: boolean;
}

/** Fausses · Marquées · Non répondues · Toutes; a row opens the question in the player. */
export function ReviewQuestionsList({ session, rows, scoreVisible }: ReviewQuestionsListProps) {
  const [tab, setTab] = useState<ReviewTab>(() => defaultReviewTab(rows, scoreVisible));
  const [shown, setShown] = useState(PAGE);
  const [restartOpen, setRestartOpen] = useState(false);
  const tabs = reviewTabs(rows, scoreVisible);
  const visible = rowsOfTab(rows, tab);
  const locked = session.status === "locked";
  const subset = (tab === "wrong" || tab === "flagged") && visible.length > 0 && !locked ? { variant: tab, count: visible.length } : null;

  return (
    <section aria-label="Questions à revoir" className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <h2 className="font-semibold">Questions à revoir</h2>

      <div role="tablist" aria-label="Filtrer les questions" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {tabs.map(({ tab: t, count }) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              setShown(PAGE);
            }}
            className={cn(
              "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
              tab === t ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
            )}
          >
            {REVIEW_TAB_LABELS[t]}
            <span className={cn("tabular-nums", tab === t ? "opacity-90" : "text-muted-foreground")}>{count}</span>
          </button>
        ))}
      </div>

      {subset && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2">
          <p className="text-sm text-muted-foreground">Une nouvelle session avec seulement ces questions.</p>
          <Button size="sm" className="h-9 rounded-xl" onClick={() => setRestartOpen(true)}>
            <RotateCcw aria-hidden="true" /> Refaire {subset.count > 1 ? `ces ${subset.count} questions` : "cette question"}
          </Button>
          <RestartSessionDialog session={session} open={restartOpen} onOpenChange={setRestartOpen} subset={subset} />
        </div>
      )}

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Aucune question ici.</p>
      ) : (
        <ul role="tabpanel" aria-label={REVIEW_TAB_LABELS[tab]} className="grid gap-2">
          {visible.slice(0, shown).map((row) => (
            <ReviewItem key={row.position} row={row} sessionId={session.id} locked={locked} />
          ))}
        </ul>
      )}

      {visible.length > shown && (
        <Button variant="outline" className="justify-self-center rounded-xl" onClick={() => setShown((n) => n + PAGE)}>
          Voir plus ({visible.length - shown})
        </Button>
      )}
    </section>
  );
}

function ReviewItem({ row, sessionId, locked }: { row: ReviewRow; sessionId: string; locked: boolean }) {
  const type = TYPE_FILTER_META[row.kind];
  const result = RESULT_META[row.result];
  const line = answerLine(row);
  const body = (
    <>
      <span className="flex items-center gap-2 text-xs">
        <span className="font-semibold text-muted-foreground tabular-nums">Q{row.position}</span>
        <span className={cn("flex items-center gap-1 font-medium", type.text)}>
          <type.icon className="size-3.5" aria-hidden="true" /> {type.label}
        </span>
        <span className={cn("ml-auto flex items-center gap-1", result.className)}>
          <result.icon className="size-3.5" aria-hidden="true" /> {result.label}
        </span>
        {row.flagged && <Flag className="size-3.5 text-qroc" aria-label="Marquée" />}
      </span>
      <span className="line-clamp-2 text-sm">{row.excerpt}</span>
      <span className="truncate text-xs text-muted-foreground">
        {row.courseName} · {row.examLabel}
      </span>
      {line && <span className={cn("text-xs font-medium", row.result === "wrong" ? "text-wrong" : "text-muted-foreground")}>{line}</span>}
    </>
  );
  const className = "grid min-w-0 gap-1 rounded-xl border px-3 py-2.5";
  if (locked) return <li className={className}>{body}</li>;
  return (
    <li>
      <FacultyLink href={`/sessions/${sessionId}?q=${row.position}`} className={cn(className, "transition-colors hover:bg-muted/50")}>
        {body}
      </FacultyLink>
    </li>
  );
}
