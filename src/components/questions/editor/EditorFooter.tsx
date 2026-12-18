"use client";

import { CornerDownLeft, Save, Send, Users } from "lucide-react";

import { SimilarQuestions } from "@/components/questions/editor/SimilarQuestions";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { plural } from "@/lib/format";
import type { SimilarQuestion } from "@/types/admin-questions";

interface EditorFooterProps {
  similar: SimilarQuestion[];
  questionHref: (id: string) => string;
  canEdit: boolean;
  /** An existing question: "Enregistrer"; a new one: "Publier". Both are live at once. */
  existing: boolean;
  answersCount: number;
  pending: boolean;
  /** Opens the next question (edit) or an empty form (new). */
  nextLabel: string;
  onSave: () => void;
  onSaveNext: () => void;
}

/** Sticky footer: duplicates, answers already given, the save buttons. */
export function EditorFooter(props: EditorFooterProps) {
  const { existing, answersCount, pending } = props;
  return (
    // Full width of the shell's <main> (px-4 md:px-8, pb-6 md:pb-8), stuck to the bottom of the screen
    <div className="sticky bottom-0 z-10 -mx-4 -mb-6 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-8 md:-mb-8 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <SimilarQuestions similar={props.similar} questionHref={props.questionHref} />
          {existing && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              Publiée · {plural(answersCount, "réponse")} d&apos;étudiants
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={props.onSave} loading={pending} disabled={!props.canEdit}>
            {existing ? <Save /> : <Send />} {existing ? "Enregistrer" : "Publier"}
          </Button>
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
