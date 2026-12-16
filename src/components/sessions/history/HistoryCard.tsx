"use client";

import { CheckCircle2, Eye, Lock, Play, Shuffle, Timer } from "lucide-react";

import { SessionTypeIcons } from "@/components/dashboard/SessionTypeIcons";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Highlight } from "@/components/sessions/exam/Highlight";
import { LinkPendingIcon, LinkPendingLabel } from "@/components/shared/LinkPending";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { formatDayMonth, formatRelative } from "@/lib/format";
import { getDominantType } from "@/lib/question-types";
import { STATUS_LABELS, TIMING_LABELS, filterSummary, moduleSummary } from "@/lib/sessions/history";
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
}

/** One past QCM session: modules, mode, status, progress, score and the button that fits its status. */
export function HistoryCard({ session, terms, now }: HistoryCardProps) {
  const { name, modules, status, score, answered, questionsCount, typeCounts } = session;
  const locked = status === "locked";
  const dominant = getDominantType(typeCounts);
  const border = locked || !dominant ? "border-l-border" : TYPE_FILTER_META[dominant].border;
  const percent = questionsCount > 0 ? Math.round((answered / questionsCount) * 100) : 0;
  const mixed = modules.length >= 2;
  const names = modules.map((m) => m.name);
  const filters = filterSummary(session);

  return (
    <li className={cn("grid gap-3 rounded-2xl border border-l-[3px] bg-card p-4 shadow-card sm:grid-cols-[1fr_auto] sm:items-center", border)}>
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className={cn("min-w-0 truncate font-semibold", locked && "text-muted-foreground")}>
            <Highlight text={name} terms={terms} />
          </h2>
          <SessionTypeIcons counts={typeCounts} muted={locked} />
        </div>

        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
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

      <MainButton session={session} />
    </li>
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

function MainButton({ session }: { session: HistorySession }) {
  const className = "rounded-xl sm:min-w-32";
  if (session.status === "locked") {
    return (
      <Button variant="outline" size="sm" asChild className={className}>
        <FacultyLink href="/subscription">
          <LinkPendingLabel>Renouveler</LinkPendingLabel>
        </FacultyLink>
      </Button>
    );
  }
  const done = session.status === "done";
  const label = done ? "Revoir" : session.status === "started" ? "Reprendre" : "Commencer";
  return (
    <Button size="sm" variant={done ? "outline" : "default"} asChild className={className}>
      <FacultyLink href={`/sessions/${session.id}`} aria-label={`${label} « ${session.name} »`}>
        <LinkPendingIcon>{done ? <Eye /> : <Play />}</LinkPendingIcon> {label}
      </FacultyLink>
    </Button>
  );
}
