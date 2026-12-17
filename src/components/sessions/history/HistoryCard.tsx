"use client";

import { CheckCircle2, Lock, RotateCcw, Shuffle, Timer } from "lucide-react";

import { SessionTypeIcons } from "@/components/dashboard/SessionTypeIcons";
import { Highlight } from "@/components/sessions/exam/Highlight";
import { ExamChips } from "@/components/sessions/history/ExamChips";
import { HistoryCardActions } from "@/components/sessions/history/HistoryCardActions";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { formatDayMonth, formatRelative } from "@/lib/format";
import { getDominantType } from "@/lib/question-types";
import { STATUS_LABELS, TIMING_LABELS, attemptLabel, filterSummary, moduleSummary } from "@/lib/sessions/history";
import { masteryLevel, type MasteryLevel } from "@/lib/sessions/insights";
import { cn } from "@/lib/utils";
import type { HistorySession, HistoryStatus } from "@/types/session-history";

const STATUS_STYLE: Record<HistoryStatus, string> = {
  todo: "bg-muted text-muted-foreground",
  started: "bg-qcm/10 text-qcm",
  done: "bg-correct/12 text-correct",
  locked: "bg-muted text-muted-foreground",
};

const SCORE_STYLE: Record<MasteryLevel, string> = { low: "text-wrong", medium: "text-qroc", high: "text-correct" };

interface HistoryCardProps {
  session: HistorySession;
  terms: string[];
  /** Server time (relative dates). */
  now: number;
  /** Year of the exam catalog links (exam sessions). */
  yearSlug: string | null;
  onRename: (name: string) => void;
  onDelete: () => void;
}

/** One past session: modules (QCM) or exams, mode, status, progress, score and its actions. */
export function HistoryCard({ session, terms, now, yearSlug, onRename, onDelete }: HistoryCardProps) {
  const { name, status, score, answered, questionsCount, typeCounts } = session;
  const locked = status === "locked";
  const dominant = getDominantType(typeCounts);
  const border = locked || !dominant ? "border-l-border" : TYPE_FILTER_META[dominant].border;
  const percent = questionsCount > 0 ? Math.round((answered / questionsCount) * 100) : 0;
  const filters = filterSummary(session);
  const attempt = attemptLabel(session.attempt);

  return (
    <li className={cn("grid gap-3 rounded-2xl border border-l-[3px] bg-card p-4 shadow-card", border)}>
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className={cn("min-w-0 truncate font-semibold", locked && "text-muted-foreground")}>
            <Highlight text={name} terms={terms} />
          </h2>
          <SessionTypeIcons counts={typeCounts} muted={locked} />
        </div>

        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          {session.mode === "exam" ? (
            // A locked session's year isn't the selected one: no catalog links
            <ExamChips exams={session.exams} terms={terms} catalogYearSlug={locked ? null : yearSlug} />
          ) : (
            <ModulesLine names={session.modules.map((m) => m.name)} terms={terms} />
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className={STATUS_STYLE[status]}>
            {locked && <Lock aria-hidden="true" />}
            {status === "done" && <CheckCircle2 aria-hidden="true" />}
            {STATUS_LABELS[status]}
          </Badge>
          <Badge variant="outline">
            {session.timing === "EXAM" && <Timer aria-hidden="true" />}
            {TIMING_LABELS[session.timing]}
            {session.timing === "EXAM" && session.timeLimitMinutes ? ` · ${session.timeLimitMinutes} min` : ""}
          </Badge>
          {attempt && (
            <Badge variant="outline">
              <RotateCcw aria-hidden="true" /> {attempt}
            </Badge>
          )}
          {session.shuffle && (
            <Badge variant="outline">
              <Shuffle aria-hidden="true" /> Mélangée
            </Badge>
          )}
          {filters && <span className="text-xs text-muted-foreground">{filters}</span>}
        </div>

        <div className="flex items-center gap-3">
          <Progress
            value={percent}
            className={cn("h-1.5 flex-1", locked && "opacity-50")}
            aria-label={`Progression : ${answered} sur ${questionsCount}`}
          />
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {answered}/{questionsCount}
          </span>
          <ScoreText session={session} score={score} />
        </div>

        <p className="text-xs text-muted-foreground">
          Créée le {formatDayMonth(session.createdAt)} · Dernière activité {formatRelative(session.updatedAt, now)}
        </p>
      </div>

      {/* Exam sessions get their other buttons in part 2 (and statistics in part 3) */}
      <HistoryCardActions session={session} onRename={onRename} onDelete={onDelete} mainOnly={session.mode === "exam"} />
    </li>
  );
}

/** QCM sessions: "Cardiologie" or "Mixte" + "Cardiologie, Pneumologie +2" (full list in a tooltip). */
function ModulesLine({ names, terms }: { names: string[]; terms: string[] }) {
  const mixed = names.length >= 2;
  return (
    <>
      {mixed && (
        <Badge variant="secondary" className="shrink-0 bg-cas-clinique/10 text-cas-clinique">
          Mixte
        </Badge>
      )}
      {mixed && names.length > 2 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className="min-w-0 truncate text-left underline-offset-2 hover:underline">
              <Highlight text={moduleSummary(names)} terms={terms} />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-72">{names.join(", ")}</TooltipContent>
        </Tooltip>
      ) : (
        <span className="min-w-0 truncate">
          <Highlight text={moduleSummary(names)} terms={terms} />
        </span>
      )}
    </>
  );
}

function ScoreText({ session, score }: { session: HistorySession; score: number | null }) {
  if (score !== null) {
    return (
      <span className={cn("text-sm font-semibold tabular-nums", SCORE_STYLE[masteryLevel(score)])}>
        {score} %<span className="sr-only"> de bonnes réponses</span>
      </span>
    );
  }
  if (session.timing === "EXAM" && session.answered > 0) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="text-sm text-muted-foreground" tabIndex={0}>
            —<span className="sr-only">Score à la fin de l&apos;examen</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>Score à la fin de l&apos;examen</TooltipContent>
      </Tooltip>
    );
  }
  return null;
}
