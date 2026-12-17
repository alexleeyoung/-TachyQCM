// Statistics of one past session, QCM or exam (Anciennes sessions part 3). The server sends one
// grouped row per (module, course, type, exam, exam year, confidence); every breakdown is computed here, so the
// tiles and the bars always add up to the same totals.

import type {
  AttemptProgress,
  BreakdownItem,
  HistoryExamRef,
  Confidence,
  ConfidenceSummary,
  ReviewResult,
  ReviewRow,
  ReviewTab,
  SessionBreakdowns,
  StatsGroup,
  StatsKind,
  StatsTotals,
} from "@/types/session-history";

export const KIND_LABELS: Record<StatsKind, string> = { QCM: "QCM", QCS: "QCS", QROC: "QROC", CAS_CLINIQUE: "Cas clinique" };
const KIND_ORDER: StatsKind[] = ["QCM", "QCS", "QROC", "CAS_CLINIQUE"];

export const CONFIDENCE_LABELS: Record<Confidence, string> = { SURE: "Sûr", UNSURE: "Pas sûr", GUESS: "Au hasard" };
const CONFIDENCE_ORDER: Confidence[] = ["SURE", "UNSURE", "GUESS"];

export const REVIEW_TABS: ReviewTab[] = ["wrong", "flagged", "unanswered", "all"];
export const REVIEW_TAB_LABELS: Record<ReviewTab, string> = {
  wrong: "Fausses",
  flagged: "Marquées",
  unanswered: "Non répondues",
  all: "Toutes",
};

export const SCORE_HIDDEN_TEXT = "Le score sera visible à la fin de l'examen";

/** An exam-mode session shows its score only once finished (no spoiler, like the player). */
export function canShowScore(s: { timing: "PRACTICE" | "EXAM"; completedAt: string | null }): boolean {
  return s.timing === "PRACTICE" || s.completedAt !== null;
}

/** May this question's correction be shown? Practice: once answered; exam: once the session is finished. */
export function isRevealed(s: { timing: "PRACTICE" | "EXAM"; completedAt: string | null }, answered: boolean): boolean {
  return s.completedAt !== null || (s.timing === "PRACTICE" && answered);
}

/** Rounded % correct among the answered ones (same rule as the cards); null before any answer. */
export function scoreOf(correct: number, answered: number): number | null {
  return answered > 0 ? Math.round((Math.min(correct, answered) / answered) * 100) : null;
}

/** Question types of the session (a case question counts as Cas clinique), for the header icons. */
export function typeCountsOf(groups: StatsGroup[]): Partial<Record<StatsKind, number>> {
  const counts: Partial<Record<StatsKind, number>> = {};
  for (const g of groups) counts[g.kind] = (counts[g.kind] ?? 0) + g.total;
  return counts;
}

/** Correct / wrong / confidence wiped while the score is hidden, so nothing of it reaches the page. */
export function hideResults(groups: StatsGroup[]): StatsGroup[] {
  return groups.map((g) => ({ ...g, correct: 0, wrong: 0, confidence: null }));
}

export function statsTotals(groups: StatsGroup[]): StatsTotals {
  const t: StatsTotals = { total: 0, answered: 0, correct: 0, wrong: 0, flagged: 0, timeSec: 0, timedCount: 0 };
  for (const g of groups) {
    t.total += g.total;
    t.answered += g.answered;
    t.correct += g.correct;
    t.wrong += g.wrong;
    t.flagged += g.flagged;
    t.timeSec += g.timeSec;
    t.timedCount += g.timedCount;
  }
  return t;
}

interface Bucket {
  key: string;
  label: string;
  order: number;
  total: number;
  answered: number;
  correct: number;
  wrong: number;
}

function addTo(map: Map<string, Bucket>, key: string, label: string, order: number, g: StatsGroup) {
  const b = map.get(key) ?? { key, label, order, total: 0, answered: 0, correct: 0, wrong: 0 };
  b.total += g.total;
  b.answered += g.answered;
  b.correct += g.correct;
  b.wrong += g.wrong;
  map.set(key, b);
}

/** Weakest first: lowest score, then the ones without a score; ties by most answered, then program order. */
export function weakestFirst(a: BreakdownItem & { order?: number }, b: BreakdownItem & { order?: number }): number {
  if (a.score !== b.score) {
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return a.score - b.score;
  }
  return b.answered - a.answered || (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label, "fr");
}

function toItem(b: Bucket, scoreVisible: boolean): BreakdownItem {
  return { key: b.key, label: b.label, total: b.total, answered: b.answered, correct: b.correct, wrong: b.wrong, score: scoreVisible ? scoreOf(b.correct, b.answered) : null };
}

function toItems(map: Map<string, Bucket>, scoreVisible: boolean): BreakdownItem[] {
  const scored = [...map.values()].map((b) => ({ bucket: b, item: toItem(b, scoreVisible) }));
  return scored.sort((x, y) => weakestFirst({ ...x.item, order: x.bucket.order }, { ...y.item, order: y.bucket.order })).map((x) => x.item);
}

/**
 * Par module (≥ 2 modules), par cours, par type; then, for a QCM session, par année d'examen
 * (≥ 2 years), and for an exam session (`exams` = its exams in the session order) par examen
 * (≥ 2 exams), in that order so it reads like the real exam sequence.
 */
export function shapeBreakdowns(groups: StatsGroup[], scoreVisible: boolean, exams?: HistoryExamRef[]): SessionBreakdowns {
  const modules = new Map<string, Bucket>();
  const courses = new Map<string, Bucket>();
  const types = new Map<string, Bucket>();
  const years = new Map<string, Bucket>();
  const byExam = new Map<string, Bucket>();
  const examRank = new Map((exams ?? []).map((e, i) => [e.id, i] as const));
  for (const g of groups) {
    addTo(modules, g.moduleId, g.moduleName, g.moduleSort, g);
    addTo(courses, g.courseId, g.courseName, g.moduleSort, g);
    addTo(types, g.kind, KIND_LABELS[g.kind], KIND_ORDER.indexOf(g.kind), g);
    addTo(years, String(g.examYear), String(g.examYear), -g.examYear, g);
    const rank = examRank.get(g.examId);
    if (exams && rank !== undefined) addTo(byExam, g.examId, exams[rank].label, rank, g);
  }
  return {
    exams: byExam.size >= 2 ? [...byExam.values()].sort((a, b) => a.order - b.order).map((b) => toItem(b, scoreVisible)) : [],
    modules: modules.size >= 2 ? toItems(modules, scoreVisible) : [],
    courses: toItems(courses, scoreVisible),
    types: toItems(types, scoreVisible),
    years: !exams && years.size >= 2 ? toItems(years, scoreVisible) : [],
  };
}

/**
 * Review numbers: "Q14" (session position), or "Examen 2 · Q 14" in a session of several exams
 * (exam rank in the session, then the question's rank among that exam's questions).
 */
export function reviewNumbers(rows: { position: number; examId: string }[], examIds?: string[]): string[] {
  if (!examIds || examIds.length < 2) return rows.map((r) => `Q${r.position}`);
  const rank = new Map(examIds.map((id, i) => [id, i + 1] as const));
  const seen = new Map<string, number>();
  return [...rows]
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => a.position - b.position)
    .map((r) => {
      const n = (seen.get(r.examId) ?? 0) + 1;
      seen.set(r.examId, n);
      return { i: r.i, text: rank.has(r.examId) ? `Examen ${rank.get(r.examId)} · Q ${n}` : `Q${r.position}` };
    })
    .sort((a, b) => a.i - b.i)
    .map((r) => r.text);
}

/** Exam order of a session: the order of each exam's first question (the order the student chose). */
export function examOrderOf<T extends { id: string }>(exams: T[], rows: { position: number; examId: string }[]): T[] {
  const first = new Map<string, number>();
  for (const r of rows) if (!first.has(r.examId) || r.position < (first.get(r.examId) ?? Infinity)) first.set(r.examId, r.position);
  return [...exams].sort((a, b) => (first.get(a.id) ?? Infinity) - (first.get(b.id) ?? Infinity) || a.id.localeCompare(b.id));
}

/** Share correct per confidence level; null when the picker was never used. */
export function confidenceSummary(groups: StatsGroup[]): ConfidenceSummary | null {
  const used = groups.filter((g) => g.confidence !== null && g.answered > 0);
  if (used.length === 0) return null;
  const shares = CONFIDENCE_ORDER.map((confidence) => {
    const mine = used.filter((g) => g.confidence === confidence);
    const correct = mine.reduce((n, g) => n + g.correct, 0);
    const graded = correct + mine.reduce((n, g) => n + g.wrong, 0);
    return { confidence, label: CONFIDENCE_LABELS[confidence], graded, correct, share: graded > 0 ? Math.round((correct / graded) * 100) : null };
  });
  const sureButWrong = used.filter((g) => g.confidence === "SURE").reduce((n, g) => n + g.wrong, 0);
  return { shares, sureButWrong };
}

/** "45 s", "12 min", "1 h 12 min". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const minutes = Math.round(s / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Result of one question as the review list shows it. */
export function reviewResult(answered: boolean, revealed: boolean, isCorrect: boolean | null): ReviewResult {
  if (!answered) return "unanswered";
  if (!revealed) return "hidden";
  if (isCorrect === null) return "pending";
  return isCorrect ? "correct" : "wrong";
}

function inTab(row: ReviewRow, tab: ReviewTab): boolean {
  if (tab === "wrong") return row.result === "wrong";
  if (tab === "flagged") return row.flagged;
  if (tab === "unanswered") return row.result === "unanswered";
  return true;
}

/** Tabs with their counts; "Fausses" only once the score may be shown. */
export function reviewTabs(rows: ReviewRow[], scoreVisible: boolean): { tab: ReviewTab; count: number }[] {
  return REVIEW_TABS.filter((tab) => tab !== "wrong" || scoreVisible).map((tab) => ({ tab, count: rows.filter((r) => inTab(r, tab)).length }));
}

export function rowsOfTab(rows: ReviewRow[], tab: ReviewTab): ReviewRow[] {
  return rows.filter((r) => inTab(r, tab));
}

/** The tab opened first: the wrong ones when there are some, else every question. */
export function defaultReviewTab(rows: ReviewRow[], scoreVisible: boolean): ReviewTab {
  return scoreVisible && rows.some((r) => r.result === "wrong") ? "wrong" : "all";
}

/** "Tu as coché B, D · Réponse : B, C" (the correct part only once corrected). */
export function answerLine(row: Pick<ReviewRow, "kind" | "selected" | "correctLabels" | "result">): string | null {
  if (row.result === "unanswered") return null;
  if (row.kind === "QROC") return row.correctLabels !== null ? "Réponse libre · voir la réponse modèle" : "Réponse libre";
  const mine = row.selected.length > 0 ? `Tu as coché ${row.selected.join(", ")}` : "Aucune option cochée";
  return row.correctLabels !== null && row.correctLabels.length > 0 ? `${mine} · Réponse : ${row.correctLabels.join(", ")}` : mine;
}

/**
 * Progress against the previous attempt, on the questions both graded (a question removed since,
 * or not answered in one of them, doesn't count). null without a shared graded question.
 */
export function attemptProgress(previous: Map<string, boolean | null>, current: Map<string, boolean | null>): AttemptProgress | null {
  let shared = 0;
  let before = 0;
  let after = 0;
  for (const [questionId, now] of current) {
    const then = previous.get(questionId);
    if (now === null || then === null || then === undefined) continue;
    shared++;
    if (then) before++;
    if (now) after++;
  }
  if (shared === 0) return null;
  const b = Math.round((before / shared) * 100);
  const a = Math.round((after / shared) * 100);
  return { shared, before: b, after: a, delta: a - b };
}

/** "Progrès : 54 % → 78 % (+24 points)". */
export function progressText(p: AttemptProgress): string {
  const sign = p.delta > 0 ? "+" : p.delta < 0 ? "−" : "±";
  const points = Math.abs(p.delta);
  return `${p.before} % → ${p.after} % (${sign}${points} point${points > 1 ? "s" : ""})`;
}
