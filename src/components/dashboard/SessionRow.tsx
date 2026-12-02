import Link from "next/link";
import { FileText, ListChecks, Lock, Play, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ContinueSession, SessionModeLabel } from "@/types/dashboard";

const MODE_STYLE: Record<SessionModeLabel, { label: string; icon: LucideIcon; tone: string; bar: string }> = {
  BY_QCM: {
    label: "QCM",
    icon: ListChecks,
    tone: "bg-qcm/10 text-qcm",
    bar: "[&>[data-slot=progress-indicator]]:bg-qcm",
  },
  BY_EXAM: {
    label: "Examen",
    icon: FileText,
    tone: "bg-qcs/10 text-qcs",
    bar: "[&>[data-slot=progress-indicator]]:bg-qcs",
  },
};

interface SessionRowProps {
  session: ContinueSession;
  now: number;
}

export function SessionRow({ session, now }: SessionRowProps) {
  const { id, name, mode, answeredCount, questionsCount, updatedAt, isLocked } = session;
  const style = MODE_STYLE[mode];
  const TileIcon = isLocked ? Lock : style.icon;
  const percent = questionsCount > 0 ? Math.round((answeredCount / questionsCount) * 100) : 0;

  return (
    <li className="-mx-2 flex flex-col gap-3 rounded-xl p-2 transition-colors duration-150 hover:bg-muted/60 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            isLocked ? "bg-muted text-muted-foreground" : style.tone,
          )}
        >
          <TileIcon className="size-5" aria-label={isLocked ? "Session verrouillée" : undefined} aria-hidden={!isLocked} />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2">
            <p className={cn("truncate font-semibold", isLocked && "text-muted-foreground")}>{name}</p>
            <Badge variant="secondary" className={style.tone}>
              {style.label}
            </Badge>
          </div>
          <div className="flex items-center gap-3">
            <Progress
              value={percent}
              className={cn("h-1.5 flex-1", isLocked ? "opacity-50" : style.bar)}
              aria-label={`Progression : ${answeredCount} sur ${questionsCount}`}
            />
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {answeredCount}/{questionsCount}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {formatRelative(updatedAt, now)}
            {isLocked && " · abonnement expiré"}
          </p>
        </div>
      </div>
      {isLocked ? (
        <Button variant="outline" size="sm" asChild className="ml-13 self-start rounded-xl sm:ml-0 sm:self-auto">
          <Link href="/subscription">Renouveler</Link>
        </Button>
      ) : (
        <Button size="sm" asChild className="ml-13 self-start rounded-xl sm:ml-0 sm:self-auto">
          <Link href={`/sessions/${id}`}>
            <Play /> Reprendre
          </Link>
        </Button>
      )}
    </li>
  );
}
