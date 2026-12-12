import { ChevronUp, EyeOff, MessageCircle, MessageSquareReply, Pin, ShieldAlert } from "lucide-react";
import Link from "next/link";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatRelative, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MyCommentsData, MyCommentView } from "@/types/discussion";

function StatusBadges({ c }: { c: MyCommentView }) {
  return (
    <>
      {c.pinned && (
        <Badge variant="outline" className="h-5 gap-1 border-primary/40 px-1.5 text-[11px] text-primary">
          <Pin className="size-3 rotate-45" aria-hidden="true" /> Épinglé
        </Badge>
      )}
      {c.status === "pending" && (
        <Badge variant="outline" className="h-5 gap-1 border-amber-500/40 px-1.5 text-[11px] text-amber-800 dark:text-amber-300">
          <EyeOff className="size-3" aria-hidden="true" /> Masqué
        </Badge>
      )}
      {c.status === "removed" && (
        <Badge variant="outline" className="h-5 gap-1 border-wrong/40 px-1.5 text-[11px] text-wrong">
          <ShieldAlert className="size-3" aria-hidden="true" /> Retiré par l&apos;équipe
        </Badge>
      )}
    </>
  );
}

/** "Mes commentaires": newest first, each with its question, votes, replies and state. */
export function MyCommentsList({ data, now }: { data: MyCommentsData; now: number }) {
  if (data.comments.length === 0) {
    return (
      <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center">
        <MessageCircle className="size-7 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground text-pretty">
          Tu n&apos;as pas encore commenté. Une fois une question corrigée, ouvre ses commentaires pour aider les autres.
        </p>
        <Button asChild variant="outline" size="sm">
          <FacultyLink href="/sessions/new/qcm">Lancer une session</FacultyLink>
        </Button>
      </div>
    );
  }
  return (
    <section aria-label="Mes commentaires" className="grid gap-3">
      <ul className="grid gap-3">
        {data.comments.map((c) => (
          <li key={c.id} className={cn("grid gap-2 rounded-2xl border bg-card p-4 shadow-card", c.status !== "visible" && "opacity-85")}>
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {c.isReply && (
                <span className="flex items-center gap-1">
                  <MessageSquareReply className="size-3.5" aria-hidden="true" /> Réponse
                </span>
              )}
              <span className="truncate">{c.examLabel}</span>
              <span>
                · <time dateTime={c.createdAt}>{formatRelative(c.createdAt, now)}</time>
              </span>
              <StatusBadges c={c} />
            </p>
            <p className="line-clamp-2 text-sm text-muted-foreground italic">{c.questionExcerpt}</p>
            <p className="line-clamp-4 text-[15px] leading-relaxed break-words whitespace-pre-line">{c.body}</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1 tabular-nums" aria-label={plural(c.upCount, "vote Utile")}>
                  <ChevronUp className="size-4" aria-hidden="true" /> {c.upCount}
                </span>
                {!c.isReply && (
                  <span className="flex items-center gap-1 tabular-nums">
                    <MessageCircle className="size-4" aria-hidden="true" /> {plural(c.replyCount, "réponse")}
                  </span>
                )}
              </p>
              <Button asChild variant="ghost" size="sm" className="h-8 text-primary">
                <Link href={c.href}>Voir la discussion</Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {data.more && <p className="text-center text-xs text-muted-foreground">Les {data.comments.length} plus récents sont affichés.</p>}
    </section>
  );
}
