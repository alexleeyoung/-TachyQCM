import { addSeconds, subDays, subMinutes } from "date-fns";

import type { Prisma, SessionMode, SessionTiming, TypeFilter } from "../../src/generated/prisma/client";
import type { YearSlug } from "../seed-data/types";
import type { BuiltQuestion, Content } from "./content";
import type { SeedContext } from "./context";
import { faker, newId, randomInt } from "./random";

export interface SessionFilter {
  mode: SessionMode;
  courseIds?: string[];
  sourceIds?: string[];
  examIds?: string[];
  yearFrom?: number;
  yearTo?: number;
  typeFilters?: TypeFilter[];
  /** Soft-deleted questions the session already contained before they were deleted. */
  keepDeletedIds?: string[];
}

export interface SessionPlan {
  userId: string;
  name: string;
  year: YearSlug;
  filter: SessionFilter;
  timing?: SessionTiming;
  timeLimitMinutes?: number;
  startedDaysAgo: number;
  /** 0 = not started, 1 = completed */
  answeredRatio: number;
  flagged?: number;
  /** Target success rate for a question (per course). */
  rate: (q: BuiltQuestion) => number;
}

export interface SessionRows {
  sessions: Prisma.StudySessionCreateManyInput[];
  courses: Prisma.SessionCourseCreateManyInput[];
  sources: Prisma.SessionSourceCreateManyInput[];
  exams: Prisma.SessionExamCreateManyInput[];
  questions: Prisma.SessionQuestionCreateManyInput[];
}

// ------------------------------------------------------------
// Question selection: same rules as the session-creation service
// ------------------------------------------------------------

function matchesType(q: BuiltQuestion, filters: TypeFilter[] | undefined) {
  if (!filters || filters.length === 0) return true;
  // QCM / QCS / QROC match standalone questions; CAS_CLINIQUE matches clinical-case questions
  return q.clinicalCaseId ? filters.includes("CAS_CLINIQUE") : filters.includes(q.type);
}

export function selectQuestions(content: Content, f: SessionFilter): BuiltQuestion[] {
  const keepDeleted = new Set(f.keepDeletedIds ?? []);
  const pool = content.questions.filter((q) => q.status === "PUBLISHED" && (!q.deletedAt || keepDeleted.has(q.id)));

  let matched: BuiltQuestion[];
  if (f.mode === "BY_EXAM") {
    const examIds = new Set(f.examIds ?? []);
    matched = pool.filter((q) => examIds.has(q.examId));
  } else {
    const courseIds = new Set(f.courseIds ?? []);
    const sourceIds = f.sourceIds ? new Set(f.sourceIds) : null;
    matched = pool.filter((q) => {
      const exam = content.examById.get(q.examId)!;
      return courseIds.has(q.courseId)
        && (f.yearFrom === undefined || exam.examYear >= f.yearFrom)
        && (f.yearTo === undefined || exam.examYear <= f.yearTo)
        && (!sourceIds || sourceIds.has(exam.sourceId))
        && matchesType(q, f.typeFilters);
    });
    // A clinical case is always served as a whole block
    const caseIds = new Set(matched.map((q) => q.clinicalCaseId).filter((id): id is string => id !== null));
    const ids = new Set(matched.map((q) => q.id));
    matched.push(...pool.filter((q) => q.clinicalCaseId && caseIds.has(q.clinicalCaseId) && !ids.has(q.id)));
  }

  // BY_EXAM keeps the chosen exams' order; both modes keep the original order inside an exam
  const examRank = new Map((f.examIds ?? []).map((id, i) => [id, i]));
  const rank = (q: BuiltQuestion) => examRank.get(q.examId) ?? q.sortKey[0];
  return matched.sort((a, b) => rank(a) - rank(b) || a.sortKey[1] - b.sortKey[1] || a.sortKey[2] - b.sortKey[2]);
}

// ------------------------------------------------------------
// Grading and answers
// ------------------------------------------------------------

function correctLabels(q: BuiltQuestion) {
  return q.options.filter((o) => o.isCorrect).map((o) => o.label);
}

/** App grading rule: QCS = the one right option; QCM = selected set equals the correct set. */
export function grade(q: BuiltQuestion, selected: string[]) {
  const correct = correctLabels(q);
  return correct.length === selected.length && correct.every((l) => selected.includes(l));
}

/** Builds an answer that is right or wrong on purpose, then checks it with the grading rule. */
function makeAnswer(q: BuiltQuestion, wantCorrect: boolean) {
  if (q.type === "QROC") {
    // Self-assessed by the student against the model answer
    return { selectedOptions: [], answerText: wantCorrect ? q.answerText : "Je ne sais pas.", isCorrect: wantCorrect };
  }
  const correct = correctLabels(q);
  const wrong = q.options.filter((o) => !o.isCorrect).map((o) => o.label);
  let selected = correct;
  if (!wantCorrect) {
    if (q.type === "QCS") selected = [faker.helpers.arrayElement(wrong)];
    else if (correct.length >= 2 && faker.datatype.boolean()) selected = correct.slice(0, -1);
    else selected = [...correct, faker.helpers.arrayElement(wrong)];
  }
  selected = [...selected].sort();
  const isCorrect = grade(q, selected);
  if (isCorrect !== wantCorrect) throw new Error(`Answer generation mismatch on question ${q.id}`);
  return { selectedOptions: selected, answerText: null, isCorrect };
}

/** Keeps each user's success rate per course close to its target, deterministically. */
class RateTracker {
  private counts = new Map<string, { answered: number; correct: number }>();

  decide(userId: string, courseId: string, rate: number) {
    const key = `${userId}|${courseId}`;
    const s = this.counts.get(key) ?? { answered: 0, correct: 0 };
    const isCorrect = s.correct < Math.round((s.answered + 1) * rate);
    s.answered += 1;
    if (isCorrect) s.correct += 1;
    this.counts.set(key, s);
    return isCorrect;
  }
}

// ------------------------------------------------------------
// Session rows
// ------------------------------------------------------------

export class SessionBuilder {
  rows: SessionRows = { sessions: [], courses: [], sources: [], exams: [], questions: [] };
  private tracker = new RateTracker();

  constructor(private ctx: SeedContext, private content: Content) {}

  add(plan: SessionPlan) {
    const questions = selectQuestions(this.content, plan.filter);
    if (questions.length === 0) throw new Error(`Session "${plan.name}" matches no question`);

    const sessionId = newId();
    const start = subDays(this.ctx.now, plan.startedDaysAgo);
    const answeredCount = Math.round(questions.length * plan.answeredRatio);
    const flagged = new Set(faker.helpers.arrayElements(questions.map((q) => q.id), plan.flagged ?? 0));

    let clock = start;
    let correctCount = 0;
    const answeredAt: Date[] = [];
    questions.forEach((q, i) => {
      const base = { sessionId, questionId: q.id, position: i + 1, isFlagged: flagged.has(q.id) };
      if (i >= answeredCount) {
        this.rows.questions.push({ ...base, selectedOptions: [] });
        return;
      }
      const timeSpentSec = randomInt(20, 120);
      clock = addSeconds(clock, timeSpentSec + randomInt(5, 30));
      const answer = makeAnswer(q, this.tracker.decide(plan.userId, q.courseId, plan.rate(q)));
      if (answer.isCorrect) correctCount += 1;
      answeredAt.push(clock);
      this.rows.questions.push({ ...base, ...answer, timeSpentSec, answeredAt: clock });
    });

    this.addSessionRow(plan, sessionId, questions.length, answeredCount, correctCount, start, answeredAt);
    this.addFilterRows(plan.filter, sessionId);
  }

  private addSessionRow(
    plan: SessionPlan, id: string, total: number, answered: number, correct: number, start: Date, answeredAt: Date[],
  ) {
    const last = answeredAt.at(-1) ?? null;
    const createdAt = subMinutes(start, 1);
    this.rows.sessions.push({
      id, userId: plan.userId, studyYearId: this.ctx.yearIds[plan.year], name: plan.name, mode: plan.filter.mode,
      timing: plan.timing ?? "PRACTICE", timeLimitMinutes: plan.timeLimitMinutes ?? null,
      examYearFrom: plan.filter.yearFrom ?? null, examYearTo: plan.filter.yearTo ?? null,
      typeFilters: plan.filter.typeFilters ?? [], shuffle: false,
      questionsCount: total, lastPosition: answered, correctCount: correct,
      startedAt: answeredAt[0] ?? null, completedAt: answered === total ? last : null,
      createdAt, updatedAt: last ?? createdAt,
    });
  }

  private addFilterRows(f: SessionFilter, sessionId: string) {
    if (f.mode === "BY_EXAM") {
      (f.examIds ?? []).forEach((examId) => this.rows.exams.push({ sessionId, examId }));
      return;
    }
    (f.courseIds ?? []).forEach((courseId) => this.rows.courses.push({ sessionId, courseId }));
    (f.sourceIds ?? []).forEach((sourceId) => this.rows.sources.push({ sessionId, sourceId }));
  }
}

/** UserCourseStat computed from the answers, never invented. */
export function computeCourseStats(content: Content, rows: SessionRows): Prisma.UserCourseStatCreateManyInput[] {
  const courseOf = new Map(content.questions.map((q) => [q.id, q.courseId]));
  const userOf = new Map(rows.sessions.map((s) => [s.id!, s.userId]));
  const stats = new Map<string, Prisma.UserCourseStatCreateManyInput>();

  for (const sq of rows.questions) {
    if (!sq.answeredAt) continue;
    const userId = userOf.get(sq.sessionId)!;
    const courseId = courseOf.get(sq.questionId)!;
    const key = `${userId}|${courseId}`;
    const s = stats.get(key) ?? { userId, courseId, answeredCount: 0, correctCount: 0, lastAnsweredAt: sq.answeredAt };
    s.answeredCount = (s.answeredCount ?? 0) + 1;
    if (sq.isCorrect) s.correctCount = (s.correctCount ?? 0) + 1;
    if (new Date(sq.answeredAt) > new Date(s.lastAnsweredAt!)) s.lastAnsweredAt = sq.answeredAt;
    stats.set(key, s);
  }
  return [...stats.values()];
}
