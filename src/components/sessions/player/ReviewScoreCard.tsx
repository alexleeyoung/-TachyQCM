import { BarChart3, CircleCheck, CircleX, Clock, History, Hourglass, LayoutDashboard, ListX, Minus, Plus } from "lucide-react";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { EXAM_HISTORY_PATH, HISTORY_PATH } from "@/lib/sessions/history";

import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Button } from "@/components/ui/button";
import { formatMinutes } from "@/lib/sessions/time";
import { cn } from "@/lib/utils";
import type { MapEntry } from "@/types/player";

interface ReviewScoreCardProps {
  sessionId: string;
  entries: MapEntry[];
  totalTimeSec: number;
  yearSlug: string;
  /** Session par questions: its statistics page; the "Anciennes sessions" link goes to its own list. */
  byQcm: boolean;
  onReviewMistakes: () => void;
}

/** Shown at the top of a finished session (review mode, spec P4). */
export function ReviewScoreCard({ sessionId, entries, totalTimeSec, yearSlug, byQcm, onReviewMistakes }: ReviewScoreCardProps) {
  const correct = entries.filter((e) => e.result === "correct").length;
  const wrong = entries.filter((e) => e.result === "wrong").length;
  const pending = entries.filter((e) => e.result === "pending").length;
  const unanswered = entries.filter((e) => !e.answered).length;
  const total = entries.length;
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  const tone = percent >= 70 ? "text-correct" : percent >= 50 ? "text-qroc" : "text-wrong";

  const stats = [
    { icon: CircleCheck, label: "Justes", value: correct, className: "text-correct" },
    { icon: CircleX, label: "Fausses", value: wrong, className: "text-wrong" },
    { icon: Minus, label: "Non répondues", value: unanswered, className: "text-muted-foreground" },
    ...(pending > 0 ? [{ icon: Hourglass, label: "À auto-évaluer", value: pending, className: "text-qroc" }] : []),
  ];

  return (
    <section aria-label="Résultat" className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card motion-safe:animate-rise-in sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Session terminée</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
            {correct} <span className="text-lg text-muted-foreground">/ {total}</span>{" "}
            <span className={cn("text-2xl", tone)}>· {percent} %</span>
          </p>
        </div>
        {totalTimeSec > 0 && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden="true" /> {formatMinutes(Math.max(1, Math.round(totalTimeSec / 60)))}
          </p>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className="flex items-center gap-2 rounded-xl border bg-muted/30 px-3 py-2">
            <s.icon className={cn("size-4", s.className)} aria-hidden="true" />
            <span className="text-sm">
              <span className="font-semibold tabular-nums">{s.value}</span> {s.label}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {wrong > 0 && (
          <Button variant="outline" onClick={onReviewMistakes}>
            <ListX /> Revoir mes erreurs
          </Button>
        )}
        <Button asChild variant="outline">
          <FacultyLink href={`/dashboard?year=${yearSlug}`}>
            <LinkPendingIcon>
              <LayoutDashboard />
            </LinkPendingIcon>
            Tableau de bord
          </FacultyLink>
        </Button>
        {byQcm && (
          <Button asChild variant="outline">
            <FacultyLink href={`${HISTORY_PATH}/${sessionId}`}>
              <LinkPendingIcon>
                <BarChart3 />
              </LinkPendingIcon>
              Voir les statistiques détaillées
            </FacultyLink>
          </Button>
        )}
        <Button asChild variant="outline">
          <FacultyLink href={`${byQcm ? HISTORY_PATH : EXAM_HISTORY_PATH}?year=${yearSlug}`}>
            <LinkPendingIcon>
              <History />
            </LinkPendingIcon>
            Voir mes anciennes sessions
          </FacultyLink>
        </Button>
        <Button asChild>
          <FacultyLink href={`/sessions/new/qcm?year=${yearSlug}`}>
            <LinkPendingIcon>
              <Plus />
            </LinkPendingIcon>
            Nouvelle session
          </FacultyLink>
        </Button>
      </div>
    </section>
  );
}
