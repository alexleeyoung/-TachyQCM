"use client";

import { CornerDownLeft, Inbox, Save, Users } from "lucide-react";

import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { SimilarQuestions } from "@/components/questions/editor/SimilarQuestions";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { EditorStatus } from "@/lib/admin/question-form";
import { plural } from "@/lib/format";
import type { SimilarQuestion } from "@/types/admin-questions";

interface EditorFooterProps {
  similar: SimilarQuestion[];
  questionHref: (id: string) => string;
  status: EditorStatus;
  canPublish: boolean;
  canEdit: boolean;
  /** Saved status of an existing question (null: new). */
  savedStatus: EditorStatus | null;
  /** A saved draft already waiting in the admin review queue. */
  ready: boolean;
  /** A draft an admin sent back (saving it sends it back to the queue). */
  sentBack: boolean;
  answersCount: number;
  pending: boolean;
  /** "Enregistrer et suivante" opens the next question (edit) or an empty form (new). */
  nextLabel: string;
  onStatus: (status: EditorStatus) => void;
  onSave: () => void;
  onSaveNext: () => void;
  /** "Enregistrer et envoyer en relecture" (sub admins' working drafts). */
  onSaveSend: () => void;
}

/** Sticky footer: duplicates, published warning, status, the save buttons. */
export function EditorFooter(props: EditorFooterProps) {
  const { status, canPublish, savedStatus, answersCount, pending, ready, sentBack } = props;
  // Sub admins say when a draft is finished; a sent-back one goes back by saving it
  const canSend = !canPublish && savedStatus !== "PUBLISHED" && !ready && !sentBack;
  return (
    // Full width of the shell's <main> (px-4 md:px-8, pb-6 md:pb-8), stuck to the bottom of the screen
    <div className="sticky bottom-0 z-10 -mx-4 -mb-6 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-8 md:-mb-8 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <SimilarQuestions similar={props.similar} questionHref={props.questionHref} />
          {savedStatus === "PUBLISHED" && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              Publiée · {plural(answersCount, "réponse")} d&apos;étudiants
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canPublish ? (
            <Select value={status} onValueChange={(v) => props.onStatus(v as EditorStatus)} disabled={!props.canEdit}>
              <SelectTrigger size="sm" className="w-32" aria-label="Statut">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DRAFT">Brouillon</SelectItem>
                <SelectItem value="PUBLISHED">Publié</SelectItem>
              </SelectContent>
            </Select>
          ) : savedStatus === "PUBLISHED" ? (
            <StatusBadge status="published" />
          ) : ready ? (
            // Sub admins always save drafts: an admin publishes them
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <StatusBadge status="inReview" /> · un admin la relira
            </span>
          ) : (
            <StatusBadge status={sentBack ? "sentBack" : "draft"} />
          )}
          <Button type="button" variant="outline" onClick={props.onSave} loading={pending} disabled={!props.canEdit}>
            <Save /> Enregistrer
          </Button>
          {canSend && (
            <Button type="button" variant="outline" onClick={props.onSaveSend} disabled={pending || !props.canEdit}>
              <Inbox /> <span className="sm:hidden">Envoyer</span>
              <span className="hidden sm:inline">Enregistrer et envoyer en relecture</span>
            </Button>
          )}
          <Button type="button" onClick={props.onSaveNext} disabled={pending || !props.canEdit} title="Ctrl + Entrée">
            {props.nextLabel}
            <span className="hidden items-center gap-0.5 sm:flex" aria-hidden="true">
              <Kbd>Ctrl</Kbd>
              <Kbd>
                <CornerDownLeft />
              </Kbd>
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
