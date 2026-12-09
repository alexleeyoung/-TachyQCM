"use client";

import Link from "next/link";
import { CircleCheck, MessageSquareWarning, PenLine } from "lucide-react";

import { Pagination } from "@/components/admin/kit/Pagination";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { QuestionTypeBadge } from "@/components/admin/questions/BankBadges";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import type { BankPage, BankRow } from "@/types/admin-question-bank";

/**
 * Tab "Renvoyées" of "Mes questions": the author's drafts an admin sent back, the oldest
 * first, each with the whole comment and "Corriger" (the editor, back here after saving).
 */
export function SentBackList({ page, size, now }: { page: BankPage; size: number; now: number }) {
  if (page.rows.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CircleCheck />
          </EmptyMedia>
          <EmptyTitle>Aucune question renvoyée</EmptyTitle>
          <EmptyDescription>Quand un admin te renvoie une question avec un commentaire, elle apparaît ici.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">Corrige-les puis enregistre : elles retournent dans la file de relecture.</p>
      <ul className="grid gap-3" aria-label="Questions renvoyées">
        {page.rows.map((row) => (
          <SentBackItem key={row.id} row={row} now={now} />
        ))}
      </ul>
      {page.total > size && <Pagination total={page.total} window={page.window} size={size} />}
    </div>
  );
}

function SentBackItem({ row, now }: { row: BankRow; now: number }) {
  const { path } = useWorkPaths();
  return (
    <li>
      <Card className="gap-0 py-0">
        <CardContent className="grid gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="grid min-w-0 flex-1 gap-1">
              <p className="line-clamp-2 text-sm font-medium">{row.excerpt}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <QuestionTypeBadge type={row.type} inCase={row.inCase} />
                <span>{row.examLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{row.courseName}</span>
              </p>
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link href={path(`/questions/${row.id}?from=sentBack`)}>
                <LinkPendingIcon className="size-4">
                  <PenLine aria-hidden="true" />
                </LinkPendingIcon>
                Corriger
              </Link>
            </Button>
          </div>
          <figure className="grid gap-1.5 rounded-xl border border-wrong/25 bg-wrong/5 p-3">
            <figcaption className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <MessageSquareWarning className="size-3.5 text-wrong" aria-hidden="true" />
              Renvoyée par <span className="font-medium text-foreground">{row.reviewedByName ?? "un admin"}</span>
              {row.reviewedAt && <RelativeTime iso={row.reviewedAt} now={now} />}
            </figcaption>
            <blockquote className="text-sm whitespace-pre-line">{row.reviewNote}</blockquote>
          </figure>
        </CardContent>
      </Card>
    </li>
  );
}
