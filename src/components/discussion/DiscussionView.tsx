"use client";

import { ArrowLeft, MessageCircle, PlayCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { QuestionCard } from "@/components/sessions/player/QuestionCard";
import { CommentsPanel } from "@/components/sessions/player/comments/CommentsPanel";
import { Button } from "@/components/ui/button";
import type { DiscussionData } from "@/types/discussion";

const NOOP = () => {};

/**
 * Read-only question page (comments part 4): the question with the student's own answer and the
 * correction, then its comments, opened on the comment of the notification.
 */
export function DiscussionView({ data, focusId }: { data: DiscussionData; focusId: string | null }) {
  const [, setCount] = useState(0);
  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 gap-1.5 text-muted-foreground">
          <FacultyLink href="/comments">
            <ArrowLeft aria-hidden="true" /> Mes commentaires
          </FacultyLink>
        </Button>
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href={data.sessionHref}>
            <PlayCircle aria-hidden="true" /> Ouvrir dans « {data.sessionName} »
          </Link>
        </Button>
      </div>

      {/* Looked at, not answered: the player's card in its corrected state, nothing clickable */}
      <div inert>
        <QuestionCard
          question={data.question}
          total={data.total}
          caseInfo={data.caseInfo}
          editable={false}
          exam={false}
          completed
          dirty={false}
          textSize={0}
          assessing={false}
          focusOnMount={false}
          onToggle={NOOP}
          onEliminate={NOOP}
          onConfidence={NOOP}
          onText={NOOP}
          onSelfAssess={NOOP}
          onNote={NOOP}
          onReport={NOOP}
        />
      </div>

      <section aria-labelledby="discussion-comments" className="grid gap-3 rounded-2xl border bg-card p-4 shadow-card sm:p-6">
        <h2 id="discussion-comments" className="flex items-center gap-2 font-semibold">
          <MessageCircle className="size-4.5" aria-hidden="true" /> Discussion
        </h2>
        <CommentsPanel sessionId={data.sessionId} questionId={data.question.questionId} onCount={setCount} focusId={focusId} />
      </section>
    </div>
  );
}
