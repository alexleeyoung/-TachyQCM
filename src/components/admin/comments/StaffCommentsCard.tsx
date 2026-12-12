"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUp, ExternalLink, MessageCircle, MessagesSquare, Pin } from "lucide-react";

import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Card } from "@/components/ui/card";
import { commentsPath } from "@/lib/comments/moderation";
import { plural } from "@/lib/format";
import type { StaffCommentsSummary } from "@/types/comments";

/**
 * Comments part 5: a question's most useful comments, read-only, for the content team
 * (question editor, reports inbox). Each opens in the moderation inbox.
 */
export function StaffCommentsCard({ summary }: { summary: StaffCommentsSummary }) {
  const { area, slug } = useWorkPaths();
  // Rendered in the browser after the data arrives: the clock is read once, at mount
  const [now] = useState(() => Date.now());
  const inbox = (id: string) => commentsPath(slug, { tab: "all", id }, area);

  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <MessagesSquare className="size-4 text-muted-foreground" aria-hidden="true" />
          Commentaires ({summary.total})
        </h3>
        {summary.top[0] && (
          <Link href={inbox(summary.top[0].id)} className="flex items-center gap-1 text-xs text-primary hover:underline">
            Modération <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        )}
      </div>

      {summary.top.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
          <MessageCircle className="size-4 shrink-0" aria-hidden="true" /> Aucun commentaire d&apos;étudiant.
        </p>
      ) : (
        <ul className="divide-y" aria-label="Commentaires les plus utiles">
          {summary.top.map((c) => (
            <li key={c.id}>
              <Link href={inbox(c.id)} className="grid gap-1 px-4 py-2.5 text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{c.authorName}</span>
                  <span className="flex items-center gap-0.5 tabular-nums" aria-label={plural(c.upCount, "vote utile")}>
                    <ArrowUp className="size-3" aria-hidden="true" /> {c.upCount}
                  </span>
                  {c.replyCount > 0 && <span>{plural(c.replyCount, "réponse")}</span>}
                  <RelativeTime iso={c.createdAt} now={now} />
                  {c.pinned && (
                    <span className="flex items-center gap-0.5 text-primary">
                      <Pin className="size-3 rotate-45" aria-hidden="true" /> Épinglé
                    </span>
                  )}
                </span>
                <span className="line-clamp-4 whitespace-pre-line">{c.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
