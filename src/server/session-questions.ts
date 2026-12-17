import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { QuestionKind } from "@/lib/question-types";
import type { QuestionFilters } from "@/lib/sessions/filters";
import type { DrawQuestion } from "@/lib/sessions/draw";

// One SQL definition of "the questions of these filters", used by the live
// preview AND by session creation, so the counter and the created session can
// never disagree (overview, Business Rule 4).

/** Published, not deleted (alias `q`). Shared with the statistics page. */
export const PUBLISHED = Prisma.sql`q.status = 'PUBLISHED' AND q.deleted_at IS NULL`;

/** The student's latest answer to q (correct or not). */
const latestAnswer = (userId: string) => Prisma.sql`(
  SELECT sq.is_correct FROM session_questions sq
  JOIN study_sessions s ON s.id = sq.session_id
  WHERE s.user_id = ${userId} AND sq.question_id = q.id AND sq.answered_at IS NOT NULL
  ORDER BY sq.answered_at DESC LIMIT 1)`;

/** q was answered at least once by the student, in any session (NOT = the UNSEEN pool). */
export const seenByUser = (userId: string) => Prisma.sql`EXISTS (
  SELECT 1 FROM session_questions sq JOIN study_sessions s ON s.id = sq.session_id
  WHERE s.user_id = ${userId} AND sq.question_id = q.id AND sq.answered_at IS NOT NULL)`;

/** The student's latest answer to q is wrong: the MISTAKES pool ("Mes erreurs"). */
export const latestAnswerWrong = (userId: string) => Prisma.sql`${latestAnswer(userId)} = false`;

function poolCondition(userId: string, pool: QuestionFilters["pool"]): Prisma.Sql {
  if (pool === "UNSEEN") return Prisma.sql`NOT ${seenByUser(userId)}`;
  if (pool === "MISTAKES") return latestAnswerWrong(userId);
  if (pool === "FAVORITES") {
    return Prisma.sql`EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = ${userId} AND f.question_id = q.id)`;
  }
  return Prisma.sql`TRUE`;
}

/** QCM / QCS / QROC match standalone questions; CAS_CLINIQUE matches every question of a case. */
function typeCondition(types: QuestionKind[]): Prisma.Sql {
  if (types.length === 0) return Prisma.sql`TRUE`;
  const standalone = types.filter((t): t is "QCM" | "QCS" | "QROC" => t !== "CAS_CLINIQUE");
  const parts: Prisma.Sql[] = [];
  if (standalone.length > 0) {
    parts.push(Prisma.sql`(q.clinical_case_id IS NULL AND q.question_type::text IN (${Prisma.join(standalone)}))`);
  }
  if (types.includes("CAS_CLINIQUE")) parts.push(Prisma.sql`q.clinical_case_id IS NOT NULL`);
  return Prisma.sql`(${Prisma.join(parts, " OR ")})`;
}

/** WHERE clause of the questions that match the filters (before completing cases). */
function matchCondition(userId: string, f: QuestionFilters): Prisma.Sql {
  const parts = [
    PUBLISHED,
    Prisma.sql`q.course_id IN (${Prisma.join(f.courseIds)})`,
    typeCondition(f.types),
    poolCondition(userId, f.pool),
  ];
  if (f.yearFrom !== null) parts.push(Prisma.sql`e.exam_year >= ${f.yearFrom}`);
  if (f.yearTo !== null) parts.push(Prisma.sql`e.exam_year <= ${f.yearTo}`);
  if (f.sourceKinds.length > 0) parts.push(Prisma.sql`e.kind::text IN (${Prisma.join(f.sourceKinds)})`);
  return Prisma.join(parts, " AND ");
}

/**
 * CTE `selected`: matching questions, plus every published question of a
 * clinical case that has at least one match (a case is always served whole).
 * `courseIds` must already be checked against the year.
 */
function selectedCte(userId: string, f: QuestionFilters): Prisma.Sql {
  return Prisma.sql`
    WITH matched AS (
      SELECT q.id, q.clinical_case_id
      FROM questions q
      JOIN exams e ON e.id = q.exam_id
      WHERE ${matchCondition(userId, f)}
    ),
    selected AS (
      SELECT id FROM matched WHERE clinical_case_id IS NULL
      UNION
      SELECT q.id FROM questions q
      WHERE ${PUBLISHED}
        AND q.clinical_case_id IN (SELECT clinical_case_id FROM matched WHERE clinical_case_id IS NOT NULL)
    )`;
}

export interface SelectionCount {
  total: number;
  byType: Partial<Record<QuestionKind, number>>;
}

/** Number of questions a session with these filters would contain, by kind. */
export async function countSelectedQuestions(userId: string, f: QuestionFilters): Promise<SelectionCount> {
  if (f.courseIds.length === 0) return { total: 0, byType: {} };
  const rows = await prisma.$queryRaw<{ kind: QuestionKind; count: number }[]>`
    ${selectedCte(userId, f)}
    SELECT CASE WHEN q.clinical_case_id IS NOT NULL THEN 'CAS_CLINIQUE' ELSE q.question_type::text END AS "kind",
           COUNT(*)::int AS "count"
    FROM selected JOIN questions q ON q.id = selected.id
    GROUP BY 1`;
  const byType: SelectionCount["byType"] = {};
  let total = 0;
  for (const r of rows) {
    byType[r.kind] = r.count;
    total += r.count;
  }
  return { total, byType };
}

/**
 * Published questions of these exams, in session order: the exams in the given
 * order, then each exam's own order (a clinical case at its slot, its questions in order).
 */
export async function listExamQuestionIds(examIds: string[]): Promise<string[]> {
  if (examIds.length === 0) return [];
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT q.id
    FROM questions q
    LEFT JOIN clinical_cases cc ON cc.id = q.clinical_case_id
    WHERE q.exam_id IN (${Prisma.join(examIds)}) AND ${PUBLISHED}
    ORDER BY array_position(${examIds}::text[], q.exam_id),
             COALESCE(cc.position, q.position),
             CASE WHEN q.clinical_case_id IS NULL THEN 0 ELSE q.position END,
             q.id`;
  return rows.map((r) => r.id);
}

/**
 * "Refaire mes erreurs": published questions of one exam whose latest answer by
 * this student is wrong, each clinical case completed, in the exam's order.
 */
export async function listExamMistakeQuestionIds(userId: string, examId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH wrong AS (
      SELECT q.id, q.clinical_case_id
      FROM questions q
      WHERE q.exam_id = ${examId} AND ${PUBLISHED} AND ${latestAnswerWrong(userId)}
    )
    SELECT q.id
    FROM questions q
    LEFT JOIN clinical_cases cc ON cc.id = q.clinical_case_id
    WHERE q.exam_id = ${examId} AND ${PUBLISHED}
      AND (q.id IN (SELECT id FROM wrong)
           OR q.clinical_case_id IN (SELECT clinical_case_id FROM wrong WHERE clinical_case_id IS NOT NULL))
    ORDER BY COALESCE(cc.position, q.position),
             CASE WHEN q.clinical_case_id IS NULL THEN 0 ELSE q.position END,
             q.id`;
  return rows.map((r) => r.id);
}

/** The selected questions with what the draw needs to order them. */
export async function listSelectedQuestions(
  client: Prisma.TransactionClient | typeof prisma,
  userId: string,
  f: QuestionFilters,
): Promise<DrawQuestion[]> {
  if (f.courseIds.length === 0) return [];
  return client.$queryRaw<DrawQuestion[]>`
    ${selectedCte(userId, f)}
    SELECT q.id,
           q.clinical_case_id AS "clinicalCaseId",
           q.exam_id AS "examId",
           e.exam_year AS "examYear",
           COALESCE(cc.position, q.position) AS "unitPosition",
           CASE WHEN q.clinical_case_id IS NULL THEN 0 ELSE q.position END AS "casePosition"
    FROM selected
    JOIN questions q ON q.id = selected.id
    JOIN exams e ON e.id = q.exam_id
    LEFT JOIN clinical_cases cc ON cc.id = q.clinical_case_id`;
}
