import Link from "next/link";
import { FileQuestion, FileWarning, Flag, Plus, Stethoscope } from "lucide-react";

import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OutlineItem, OutlineQuestion } from "@/types/admin-exams";

/** "+ Cas": clinical cases come in Part 6. */
function SoonButton({ label }: { label: string }) {
  return (
    <Button variant="outline" size="sm" disabled aria-label={`${label} (bientôt)`}>
      <Plus aria-hidden="true" /> {label}
      <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
        Bientôt
      </Badge>
    </Button>
  );
}

function QuestionRow({ q, number, href }: { q: OutlineQuestion; number: number; href: string }) {
  const meta = TYPE_FILTER_META[q.type];
  return (
    <li className="relative flex flex-col gap-1.5 px-4 py-2.5 hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="w-6 shrink-0 text-right text-sm text-muted-foreground tabular-nums">{number}</span>
        <Badge variant="outline" className={cn("w-14 shrink-0 justify-center gap-1", meta.text)}>
          {q.type}
        </Badge>
        {/* The whole row opens the editor (the link's box covers it) */}
        <Link href={href} className="min-w-0 flex-1 truncate text-sm outline-none after:absolute after:inset-0 focus-visible:underline" title={q.excerpt}>
          <span className="sr-only">Question {number} : </span>
          {q.excerpt}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-9 sm:pl-0">
        <span className="max-w-40 truncate text-xs text-muted-foreground">{q.courseName}</span>
        {q.noExplanation && (
          <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400" title="Sans explication">
            <FileWarning className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Sans explication</span>
          </span>
        )}
        {q.openReports > 0 && (
          <span className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400" title={plural(q.openReports, "signalement")}>
            <Flag className="size-3.5" aria-hidden="true" /> {q.openReports}
            <span className="sr-only">{plural(q.openReports, "signalement")} ouvert{q.openReports > 1 ? "s" : ""}</span>
          </span>
        )}
        <StatusBadge status={q.status === "PUBLISHED" ? "published" : "draft"} />
      </div>
    </li>
  );
}

interface ExamOutlineProps {
  items: OutlineItem[];
  deleted: number;
  /** The editor of a new question in this exam. */
  newQuestionHref: string;
  /** Prefix of a question's editor: `${questionBase}${id}`. */
  questionBase: string;
}

/** Questions and clinical cases in exam order, as students get them. Numbers follow that order; a row opens the editor. */
export function ExamOutline({ items, deleted, newQuestionHref, questionBase }: ExamOutlineProps) {
  const ordered = items.flatMap((item) => (item.kind === "question" ? [item.question] : item.questions));
  const numbers = new Map(ordered.map((q, i) => [q.id, i + 1]));
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle>Contenu</CardTitle>
        <CardAction className="flex gap-2">
          <Button size="sm" asChild>
            <Link href={newQuestionHref}>
              <Plus aria-hidden="true" /> Question
            </Link>
          </Button>
          <SoonButton label="Cas" />
        </CardAction>
      </CardHeader>
      <CardContent className="px-0">
        {items.length === 0 ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileQuestion aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>Aucune question pour l&apos;instant</EmptyTitle>
              <EmptyDescription>Ajoute la première avec « + Question » (les cas cliniques arrivent bientôt).</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="divide-y" aria-label="Contenu de l'examen">
            {items.map((item) =>
              item.kind === "question" ? (
                <QuestionRow key={item.question.id} q={item.question} number={numbers.get(item.question.id)!} href={`${questionBase}${item.question.id}`} />
              ) : (
                <li key={item.id} className="p-2">
                  <div className="rounded-xl border border-l-4 border-l-cas-clinique">
                    <div className="flex items-center gap-2 px-3 py-2">
                      <Stethoscope className="size-4 shrink-0 text-cas-clinique" aria-hidden="true" />
                      <span className="shrink-0 text-sm font-semibold">Cas clinique {item.number}</span>
                      <span className="min-w-0 truncate text-sm text-muted-foreground" title={item.excerpt}>
                        · {item.excerpt}
                      </span>
                    </div>
                    {item.questions.length === 0 ? (
                      <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Aucune question dans ce cas.</p>
                    ) : (
                      <ol className="divide-y border-t">
                        {item.questions.map((q) => (
                          <QuestionRow key={q.id} q={q} number={numbers.get(q.id)!} href={`${questionBase}${q.id}`} />
                        ))}
                      </ol>
                    )}
                  </div>
                </li>
              ),
            )}
          </ol>
        )}
        {deleted > 0 && (
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            {deleted > 1
              ? `${deleted} questions supprimées ne sont pas affichées (gardées pour les sessions qui les contiennent).`
              : "1 question supprimée n'est pas affichée (gardée pour les sessions qui la contiennent)."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
