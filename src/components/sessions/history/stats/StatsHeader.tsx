"use client";

import { ArrowLeft, CheckCircle2, Lock, RotateCcw, Shuffle, Timer } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";

import { deleteSessionAction, renameSessionAction } from "@/actions/session-history";
import { SessionTypeIcons } from "@/components/dashboard/SessionTypeIcons";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useFaculty, useFacultyPath } from "@/components/faculty/FacultyProvider";
import { ExamChips } from "@/components/sessions/history/ExamChips";
import { HistoryCardActions } from "@/components/sessions/history/HistoryCardActions";
import { Badge } from "@/components/ui/badge";
import { formatDayMonth } from "@/lib/format";
import { STATUS_LABELS, TIMING_LABELS, attemptLabel, filterSummary, historyPath } from "@/lib/sessions/history";
import { cn } from "@/lib/utils";
import type { HistorySession } from "@/types/session-history";

interface StatsHeaderProps {
  session: HistorySession;
  yearSlug: string;
}

/** Name, modules (or exams), mode, status, date and filters, then the card's actions (delete goes back to the list). */
export function StatsHeader({ session, yearSlug }: StatsHeaderProps) {
  const router = useRouter();
  const path = useFacultyPath();
  const { slug } = useFaculty();
  const [name, setName] = useOptimistic(session.name);
  const listHref = `${historyPath(session.mode)}?year=${yearSlug}`;
  const shown = { ...session, name };
  const mixed = session.mode === "qcm" && session.modules.length >= 2;
  const filters = filterSummary(session);
  const attempt = attemptLabel(session.attempt);
  const locked = session.status === "locked";

  function rename(next: string) {
    startTransition(async () => {
      setName(next);
      const result = await renameSessionAction({ facultySlug: slug, sessionId: session.id, name: next, expectedName: session.name });
      if (result.success) toast.success(`Session renommée : « ${result.data.name} »`);
      else toast.error(result.error);
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteSessionAction({ facultySlug: slug, sessionId: session.id });
      if (!result.success) return void toast.error(result.error);
      toast.success("Session supprimée");
      router.replace(path(listHref));
    });
  }

  return (
    <header className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <FacultyLink href={listHref} className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Anciennes sessions
      </FacultyLink>

      <div className="grid min-w-0 gap-2">
        <p className="eyebrow">Statistiques</p>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h1 className={cn("min-w-0 text-xl font-semibold tracking-tight break-words sm:text-2xl", locked && "text-muted-foreground")}>{name}</h1>
          <SessionTypeIcons counts={session.typeCounts} muted={locked} />
        </div>
        <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {mixed && (
            <Badge variant="secondary" className="shrink-0 bg-cas-clinique/10 text-cas-clinique">
              Mixte
            </Badge>
          )}
          {session.mode === "exam" ? (
            <ExamChips exams={session.exams} terms={[]} catalogYearSlug={locked ? null : yearSlug} />
          ) : (
            <span className="min-w-0">{session.modules.map((m) => m.name).join(", ") || "Aucun module"}</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className={locked || session.status === "todo" ? "bg-muted text-muted-foreground" : session.status === "done" ? "bg-correct/12 text-correct" : "bg-qcm/10 text-qcm"}>
            {locked && <Lock aria-hidden="true" />}
            {session.status === "done" && <CheckCircle2 aria-hidden="true" />}
            {STATUS_LABELS[session.status]}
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
        <p className="text-xs text-muted-foreground">Créée le {formatDayMonth(session.createdAt)}</p>
      </div>

      <HistoryCardActions session={shown} onRename={rename} onDelete={remove} onStatsPage />
    </header>
  );
}
