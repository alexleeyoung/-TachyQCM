// Favorites page (`/<faculty>/favorites`).

import type { QuestionKind } from "@/lib/question-types";
import type { CaseInfo } from "@/lib/sessions/map";
import type { PlayerQuestion } from "@/types/player";

/** One starred question in the list: never options, corrections or explanations. */
export interface FavoriteRow {
  questionId: string;
  /** QCM / QCS / QROC standalone, CAS_CLINIQUE inside a case (same as the type filter). */
  kind: QuestionKind;
  moduleId: string;
  moduleName: string;
  courseName: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  examLabel: string;
  excerpt: string;
  /** The student's private note on it. */
  note: string | null;
  /** ISO, when it was starred. */
  createdAt: string;
}

export interface FavoriteModule {
  id: string;
  name: string;
}

export interface FavoritesData {
  rows: FavoriteRow[];
  /** Modules that have favorites, in the year's order. */
  modules: FavoriteModule[];
  /** More than the loaded ones exist (cap reached). */
  truncated: boolean;
}

/** A favorite opened inline: the player's card, with its correction only when already corrected. */
export type FavoriteDetail =
  | {
      status: "ok";
      corrected: boolean;
      question: PlayerQuestion;
      total: number;
      caseInfo: CaseInfo | null;
      sessionHref: string;
      sessionName: string;
      /** Discussion page, when corrected and comments are open for this student. */
      discussionHref: string | null;
    }
  /** Starred, but in no open session of theirs anymore (deleted session). */
  | { status: "no-session" };
