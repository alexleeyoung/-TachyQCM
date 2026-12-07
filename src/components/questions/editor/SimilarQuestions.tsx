"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";

import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SimilarQuestion } from "@/types/admin-questions";

interface SimilarQuestionsProps {
  similar: SimilarQuestion[];
  /** "/admin/alger/questions/" + id */
  questionHref: (id: string) => string;
}

/** "⚠ 2 questions similaires": a warning only, saving is never blocked. */
export function SimilarQuestions({ similar, questionHref }: SimilarQuestionsProps) {
  if (similar.length === 0) return null;
  const n = similar.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="text-amber-700 dark:text-amber-400">
          <TriangleAlert /> {n} question{n > 1 ? "s" : ""} similaire{n > 1 ? "s" : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <p className="border-b px-3 py-2 text-xs text-muted-foreground">Dans ce module. Vérifie que ce n&apos;est pas un doublon : l&apos;enregistrement reste possible.</p>
        <ul className="divide-y">
          {similar.map((q) => (
            <li key={q.id} className="grid gap-1 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate">{q.examLabel}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums">{Math.round(q.score * 100)} %</span>
                  <StatusBadge status={q.status === "PUBLISHED" ? "published" : "draft"} />
                </span>
              </div>
              <p className="line-clamp-3 text-sm">{q.excerpt}</p>
              <Link href={questionHref(q.id)} target="_blank" className="text-xs font-medium text-primary hover:underline">
                Ouvrir dans un nouvel onglet
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
