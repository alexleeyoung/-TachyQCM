// Data of the session player (/sessions/[id]). Shared by the server, the actions and the client.

export type ChoiceType = "QCM" | "QCS";
export type PlayerQuestionType = ChoiceType | "QROC";
export type Timing = "PRACTICE" | "EXAM";
export type ConfidenceLevel = "SURE" | "UNSURE" | "GUESS";
export type ReportReasonCode = "WRONG_ANSWER" | "TYPO" | "OUTDATED" | "IMAGE_MISSING" | "OTHER";

/** null = nothing to show yet (unanswered, or exam not finished). */
export type MapResult = "correct" | "wrong" | "pending" | null;

/** One cell of the question map: light, every question of the session. */
export interface MapEntry {
  position: number;
  questionId: string;
  type: PlayerQuestionType;
  caseId: string | null;
  answered: boolean;
  flagged: boolean;
  result: MapResult;
}

export interface PlayerSessionInfo {
  id: string;
  name: string;
  mode: "BY_QCM" | "BY_EXAM";
  timing: Timing;
  timeLimitMinutes: number | null;
  /** ISO dates. */
  deadline: string | null;
  completedAt: string | null;
  serverNow: string;
  questionsCount: number;
  year: { name: string; slug: string };
  /** Student's average seconds per answered question, null under 3 answers. */
  avgSecondsPerQuestion: number | null;
  totalTimeSec: number;
}

export interface OptionStats {
  /** Number of answers the percentages are based on. */
  total: number;
  /** Percentage (0–100) of answers that selected each label. */
  byLabel: Record<string, number>;
}

/** What the student may see once the question is corrected. */
export interface Correction {
  correctLabels: string[];
  /** null = QROC not self-assessed yet. */
  isCorrect: boolean | null;
  explanation: string | null;
  modelAnswer: string | null;
  optionStats: OptionStats | null;
  /** Comments of the question; null = comments are off for this student (comments part 1). */
  commentCount: number | null;
}

/** The student's answer as stored (plus local edits in the client). */
export interface PlayerAnswer {
  selected: string[];
  text: string;
  eliminated: string[];
  confidence: ConfidenceLevel | null;
  /** Saved on the server (practice: validated; exam: saved; QROC: revealed). */
  answered: boolean;
}

export interface PlayerQuestion {
  position: number;
  questionId: string;
  type: PlayerQuestionType;
  statement: string;
  imageUrl: string | null;
  /** Screen-reader text of the image (null: a generic "Image de la question N"). */
  imageAlt: string | null;
  options: { label: string; text: string }[];
  courseName: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  examLabel: string;
  clinicalCase: { id: string; statement: string; imageUrl: string | null; imageAlt: string | null } | null;
  favorite: boolean;
  note: string | null;
  answer: PlayerAnswer;
  /** Never present before the question may be corrected. */
  correction: Correction | null;
}

export interface PlayerData {
  session: PlayerSessionInfo;
  map: MapEntry[];
  questions: PlayerQuestion[];
  startPosition: number;
}

export type PlayerLoad =
  | { status: "not-found" }
  /** The URL faculty isn't the session's: the page redirects to the right URL. */
  | { status: "moved"; facultySlug: string }
  /** `fromTrial`: the year's only periods were free trials ("Activer" instead of "Renouveler"). */
  | { status: "locked"; name: string; year: { name: string; slug: string }; fromTrial: boolean }
  | { status: "ok"; data: PlayerData };
