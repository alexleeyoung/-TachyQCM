import Link from "next/link";
import { Lock, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatRelative } from "@/lib/format";
import type { ContinueSession, SessionModeLabel } from "@/types/dashboard";

const MODE_BADGE: Record<SessionModeLabel, { label: string; className: string }> = {
  BY_QCM: { label: "QCM", className: "bg-qcm/10 text-qcm" },
  BY_EXAM: { label: "Examen", className: "bg-qcs/10 text-qcs" },
};

interface SessionRowProps {
  session: ContinueSession;
  now: number;
}

export function SessionRow({ session, now }: SessionRowProps) {
  const { id, name, mode, answeredCount, questionsCount, updatedAt, isLocked } = session;
  const badge = MODE_BADGE[mode];
  const percent = questionsCount > 0 ? Math.round((answeredCount / questionsCount) * 100) : 0;

  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          {isLocked && (
            <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="Session verrouillée" />
          )}
          <p className="truncate font-medium">{name}</p>
          <Badge variant="secondary" className={badge.className}>
            {badge.label}
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          <Progress
            value={percent}
            className="h-1.5 flex-1"
            aria-label={`Progression : ${answeredCount} sur ${questionsCount}`}
          />
          <span className="text-xs text-muted-foreground tabular-nums">
            {answeredCount}/{questionsCount}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {formatRelative(updatedAt, now)}
          {isLocked && " · abonnement expiré"}
        </p>
      </div>
      {isLocked ? (
        <Button variant="outline" size="sm" asChild className="self-start sm:self-auto">
          <Link href="/subscription">Renouveler</Link>
        </Button>
      ) : (
        <Button size="sm" asChild className="self-start sm:self-auto">
          <Link href={`/sessions/${id}`}>
            <Play /> Reprendre
          </Link>
        </Button>
      )}
    </li>
  );
}
