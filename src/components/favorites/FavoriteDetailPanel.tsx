"use client";

import { Lock, MessageCircle, PlayCircle, RotateCw } from "lucide-react";
import Link from "next/link";

import { QuestionCard } from "@/components/sessions/player/QuestionCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FavoriteDetail } from "@/types/favorites";

const NOOP = () => {};

export type DetailState = { status: "loading" } | { status: "error"; error: string } | { status: "loaded"; detail: FavoriteDetail };

/**
 * A favorite opened under its row: the player's card, read only. The correction is there only when
 * the student was already corrected on the question (the server decides, like the player).
 */
export function FavoriteDetailPanel({ state, onRetry }: { state: DetailState; onRetry: () => void }) {
  if (state.status === "loading") {
    return (
      <div className="grid gap-3" aria-busy="true">
        <span className="sr-only">Chargement de la question…</span>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3 text-sm">
        <span className="text-muted-foreground">{state.error}</span>
        <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
          <RotateCw aria-hidden="true" /> Réessayer
        </Button>
      </div>
    );
  }
  const { detail } = state;
  if (detail.status === "no-session") {
    return (
      <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
        Cette question n&apos;est plus dans une de tes sessions. Crée une session avec tes favoris pour la retravailler.
      </p>
    );
  }

  return (
    <div className="grid min-w-0 gap-3">
      {!detail.corrected && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          Tu n&apos;as pas encore la correction de cette question. Réponds-y dans ta session pour la voir.
        </p>
      )}
      {/* Looked at, not answered: nothing clickable */}
      <div inert className="min-w-0">
        <QuestionCard
          question={detail.question}
          total={detail.total}
          caseInfo={detail.caseInfo}
          editable={false}
          exam={false}
          completed={detail.corrected}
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
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm" className="max-w-full gap-1.5">
          <Link href={detail.sessionHref}>
            <PlayCircle aria-hidden="true" />
            <span className="truncate">Ouvrir dans « {detail.sessionName} »</span>
          </Link>
        </Button>
        {detail.discussionHref && (
          <Button asChild variant="ghost" size="sm" className="gap-1.5">
            <Link href={detail.discussionHref}>
              <MessageCircle aria-hidden="true" /> Voir la discussion
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
