"use client";

import { ChevronUp, EyeOff, Lock, MessageCircle, MessageSquareReply } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { profileCommentsAction } from "@/actions/profile";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COMMENT_SORTS, mergePages, SORT_LABELS, type CommentSort } from "@/lib/comments/rules";
import { formatRelative, plural } from "@/lib/format";
import { profilePath } from "@/lib/profile/rules";
import { cn } from "@/lib/utils";
import type { ProfileComment, ProfileCommentPage } from "@/types/profile";

interface ProfileCommentsProps {
  handle: string;
  name: string;
  mine: boolean;
  sort: CommentSort;
  initial: ProfileCommentPage;
  now: number;
}

export const NOT_CORRECTED_TEXT = "Réponds à cette question pour voir ce commentaire";

function CommentCard({ c, now }: { c: ProfileComment; now: number }) {
  const body = (
    <>
      <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {c.isReply && (
          <span className="flex items-center gap-1">
            <MessageSquareReply className="size-3.5" aria-hidden="true" /> Réponse
          </span>
        )}
        <span className="truncate font-medium text-foreground/80">{c.examLabel}</span>
        <span>
          · <time dateTime={c.createdAt}>{formatRelative(c.createdAt, now)}</time>
        </span>
        {c.hidden && (
          <Badge variant="outline" className="h-5 gap-1 border-amber-500/40 px-1.5 text-[11px] text-amber-800 dark:text-amber-300">
            <EyeOff className="size-3" aria-hidden="true" /> Masqué
          </Badge>
        )}
      </p>
      {c.body !== null ? (
        <p className="line-clamp-4 text-[15px] leading-relaxed break-words whitespace-pre-line">{c.body}</p>
      ) : (
        <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          {NOT_CORRECTED_TEXT}
        </p>
      )}
      {c.body !== null && (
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
      )}
    </>
  );
  const box = "grid gap-2 rounded-2xl border bg-card p-4 shadow-card";
  return c.href ? (
    <Link href={c.href} className={cn(box, "transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}>
      {body}
    </Link>
  ) : (
    <div className={cn(box, c.hidden && "opacity-85")}>{body}</div>
  );
}

/** "Les plus utiles" / "Récents", 10 at a time; a comment on a question the visitor isn't corrected on shows no text. */
export function ProfileComments({ handle, name, mine, sort, initial, now }: ProfileCommentsProps) {
  const { slug } = useFaculty();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);

  const more = async () => {
    setLoading(true);
    const result = await profileCommentsAction({ faculty: slug, handle, sort, cursor });
    setLoading(false);
    if (!result.success) return void toast.error(result.error);
    setItems((current) => mergePages(current, result.data.items));
    setCursor(result.data.nextCursor);
  };

  const firstName = name.split(" ")[0] ?? name;
  return (
    <section aria-labelledby="profile-comments" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="profile-comments" className="text-lg font-semibold">
          {mine ? "Mes commentaires" : "Ses commentaires"}
        </h2>
        <nav aria-label="Trier les commentaires" className="flex rounded-lg border bg-muted/40 p-0.5">
          {COMMENT_SORTS.map((s) => (
            <Link
              key={s}
              href={`${profilePath(slug, handle)}${s === "recent" ? "?sort=recent" : ""}`}
              replace
              scroll={false}
              aria-current={s === sort ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                s === sort && "bg-background font-medium text-foreground shadow-sm",
              )}
            >
              {SORT_LABELS[s]}
            </Link>
          ))}
        </nav>
      </div>

      {items.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
          <MessageCircle className="size-7 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{mine ? "Tu n'as pas encore commenté dans cette faculté." : `${firstName} n'a pas encore commenté.`}</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {items.map((c) => (
            <li key={c.id}>
              <CommentCard c={c} now={now} />
            </li>
          ))}
        </ul>
      )}

      {cursor && (
        <Button variant="outline" className="justify-self-center" loading={loading} onClick={() => void more()}>
          Voir plus
        </Button>
      )}
    </section>
  );
}
