import { FacultyLink } from "@/components/faculty/FacultyLink";
import { FileText, ListChecks, Lock, Play, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SessionTypeIcons } from "@/components/dashboard/SessionTypeIcons";
import { LinkPendingIcon, LinkPendingLabel } from "@/components/shared/LinkPending";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { formatRelative } from "@/lib/format";
import { getDominantType } from "@/lib/question-types";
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
  const { id, name, mode, answeredCount, questionsCount, updatedAt, isLocked, typeCounts } = session;
  const style = MODE_STYLE[mode];
  const TileIcon = isLocked ? Lock : style.icon;
  const percent = questionsCount > 0 ? Math.round((answeredCount / questionsCount) * 100) : 0;
  // Left border = the session's most frequent question type
  const dominant = getDominantType(typeCounts);
  const border = isLocked || !dominant ? "border-l-border" : TYPE_FILTER_META[dominant].border;

  return (
    <li
      className={cn(
        "-mx-2 flex flex-col gap-3 rounded-xl border-l-[3px] p-2 pl-3 transition-colors duration-150 hover:bg-muted/60 sm:flex-row sm:items-center sm:gap-4",
        border,
      )}
    >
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
            <SessionTypeIcons counts={typeCounts} muted={isLocked} />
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
          <FacultyLink href="/subscription">
            <LinkPendingLabel>Renouveler</LinkPendingLabel>
          </FacultyLink>
        </Button>
      ) : (
        <Button size="sm" asChild className="ml-13 self-start rounded-xl sm:ml-0 sm:self-auto">
          <FacultyLink href={`/sessions/${id}`}>
            <LinkPendingIcon>
              <Play />
            </LinkPendingIcon>{" "}
            Reprendre
          </FacultyLink>
        </Button>
      )}
    </li>
  );
}
