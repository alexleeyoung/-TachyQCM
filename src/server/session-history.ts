import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { likeContains } from "@/lib/admin/question-bank";
import { prisma } from "@/lib/prisma";
import { countTypes, type TypeGroup } from "@/lib/question-types";
import { searchTerms } from "@/lib/sessions/exam-filters";
import {
  ATTEMPT_DEPTH_MAX,
  HISTORY_SEARCH_MAX,
  comboKey,
  computeHistoryFacets,
  filterHistory,
  historyModules,
  historyPage,
  historyRelaxSuggestions,
  historyStateFromParams,
  restartQuestionIds,
  restartVariantName,
  type HistoryRelax,
  sessionScore,
  sessionStatus,
  sortHistory,
} from "@/lib/sessions/history";
import { first, type Params } from "@/lib/sessions/url";
import { excerpt } from "@/lib/admin/exams";
import { examLabel } from "@/lib/sessions/exams";
import {
  attemptProgress,
  canShowScore,
  confidenceSummary,
  examOrderOf,
  hideResults,
  isRevealed,
  reviewNumbers,
  reviewResult,
  shapeBreakdowns,
  statsTotals,
  typeCountsOf,
} from "@/lib/sessions/session-stats";
import { canOpenFacultyYear, getAccessibleFacultyYearIds } from "@/server/access";
import { uniqueName } from "@/server/sessions";
import { trialOnlyYearIds } from "@/server/trial";
import type {
  HistoryMode,
  HistoryModuleRef,
  HistoryPage,
  HistoryRow,
  HistoryState,
  HistoryTiming,
  RestartRow,
  RestartVariant,
  ReviewRow,
  SessionStats,
  StatsGroup,
} from "@/types/session-history";

interface RawRow {
  id: string;
  name: string;
  timing: HistoryTiming;
  timeLimitMinutes: number | null;
  shuffle: boolean;
  examYearFrom: number | null;
  examYearTo: number | null;
  typeFilters: string[];
  kindFilters: string[];
  modules: HistoryModuleRef[];
  exams: RawExam[];
  questionsCount: number;
  answered: number;
  correct: number;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  facultyYearId: string;
  attempt: number;
  matches: boolean;
}

interface RawExam {
  id: string;
  moduleName: string;
  examYear: number;
  period: string;
  kind: string;
}

/**
 * Every word in the session name, or (QCM) a chosen course or its module, or (exam) a chosen
 * exam's module, year, period or kind; accent- and case-insensitive.
 */
function searchCondition(query: string, mode: HistoryMode): Prisma.Sql {
  const terms = searchTerms(query);
  if (terms.length === 0) return Prisma.sql`TRUE`;
  return Prisma.join(
    terms.map((term) => {
      const pattern = Prisma.sql`unaccent(${likeContains(term)})`;
      const inside =
        mode === "exam"
          ? Prisma.sql`EXISTS (SELECT 1 FROM session_exams sx JOIN exams e ON e.id = sx.exam_id JOIN modules m ON m.id = e.module_id
                   WHERE sx.session_id = s.id
                     AND (unaccent(lower(m.name)) LIKE ${pattern} OR e.exam_year::text LIKE ${pattern}
                          OR lower(e.period::text) LIKE ${pattern} OR lower(e.kind::text) LIKE ${pattern}))`
          : Prisma.sql`EXISTS (SELECT 1 FROM session_courses sc JOIN courses c ON c.id = sc.course_id JOIN modules m ON m.id = c.module_id
                   WHERE sc.session_id = s.id
                     AND (unaccent(lower(c.name)) LIKE ${pattern} OR unaccent(lower(m.name)) LIKE ${pattern}))`;
      return Prisma.sql`(unaccent(lower(s.name)) LIKE ${pattern} OR ${inside})`;
    }),
    " AND ",
  );
}

/** (session, module) pairs: QCM from the chosen courses (else the questions), exam from the chosen exams. */
function sessionModulePairs(mode: HistoryMode): Prisma.Sql {
  if (mode === "exam") {
    return Prisma.sql`SELECT DISTINCT sx.session_id, e.module_id
        FROM s JOIN session_exams sx ON sx.session_id = s.id JOIN exams e ON e.id = sx.exam_id`;
  }
  return Prisma.sql`SELECT DISTINCT sc.session_id, c.module_id
        FROM s JOIN session_courses sc ON sc.session_id = s.id JOIN courses c ON c.id = sc.course_id
        UNION
        SELECT DISTINCT sq.session_id, c.module_id
        FROM s JOIN session_questions sq ON sq.session_id = s.id
        JOIN questions q ON q.id = sq.question_id JOIN courses c ON c.id = q.course_id
        WHERE NOT EXISTS (SELECT 1 FROM session_courses sc2 WHERE sc2.session_id = s.id)`;
}

/**
 * The student's sessions of one mode in this faculty: the selected year's, plus the locked ones of
 * expired years (decision H2: the year card only offers open years). Light rows, one query.
 * Exam sessions carry their exams in the chosen order (the order of each exam's first question).
 */
export async function loadHistoryRows(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
  query: string,
  mode: HistoryMode = "qcm",
): Promise<HistoryRow[]> {
  const sessionMode = mode === "exam" ? "BY_EXAM" : "BY_QCM";
  const rows = await prisma.$queryRaw<RawRow[]>`
    WITH s AS (
      SELECT ss.* FROM study_sessions ss
      JOIN faculty_years fy ON fy.id = ss.faculty_year_id AND fy.faculty_id = ${facultyId}
      WHERE ss.user_id = ${userId} AND ss.mode = ${sessionMode}::"SessionMode"
        AND (ss.faculty_year_id = ${yearId}::text OR ss.faculty_year_id <> ALL(${accessibleYearIds}::text[]))
    ),
    sm AS (
      SELECT x.session_id,
             json_agg(json_build_object('id', m.id, 'name', m.name, 'sort', m.sort_order) ORDER BY m.sort_order, m.name) AS modules
      FROM (${sessionModulePairs(mode)}) x
      JOIN modules m ON m.id = x.module_id
      GROUP BY x.session_id
    ),
    se AS (
      SELECT x.session_id,
             json_agg(json_build_object('id', e.id, 'moduleName', m.name, 'examYear', e.exam_year, 'period', e.period, 'kind', e.kind)
                      ORDER BY x.first_position NULLS LAST, e.id) AS exams
      FROM (
        SELECT sx.session_id, sx.exam_id, MIN(sq.position) AS first_position
        FROM s JOIN session_exams sx ON sx.session_id = s.id
        LEFT JOIN (session_questions sq JOIN questions q ON q.id = sq.question_id)
          ON sq.session_id = sx.session_id AND q.exam_id = sx.exam_id
        GROUP BY sx.session_id, sx.exam_id
      ) x
      JOIN exams e ON e.id = x.exam_id JOIN modules m ON m.id = e.module_id
      GROUP BY x.session_id
    ),
    sa AS (
      SELECT sq.session_id, COUNT(sq.answered_at)::int AS answered
      FROM s JOIN session_questions sq ON sq.session_id = s.id
      GROUP BY sq.session_id
    )
    SELECT s.id, s.name, s.timing::text AS "timing", s.time_limit_minutes AS "timeLimitMinutes", s.shuffle,
           s.exam_year_from AS "examYearFrom", s.exam_year_to AS "examYearTo",
           COALESCE(s.type_filters::text[], '{}') AS "typeFilters",
           COALESCE(s.kind_filters::text[], '{}') AS "kindFilters",
           COALESCE(sm.modules, '[]'::json) AS "modules",
           COALESCE(se.exams, '[]'::json) AS "exams",
           s.questions_count AS "questionsCount", COALESCE(sa.answered, 0) AS "answered", s.correct_count AS "correct",
           s.completed_at AS "completedAt", s.created_at AS "createdAt", s.updated_at AS "updatedAt",
           s.faculty_year_id AS "facultyYearId", COALESCE(at.attempt, 1) AS "attempt",
           (${searchCondition(query, mode)}) AS "matches"
    FROM s
    LEFT JOIN sm ON sm.session_id = s.id
    LEFT JOIN se ON se.session_id = s.id
    LEFT JOIN sa ON sa.session_id = s.id
    LEFT JOIN LATERAL (
      WITH RECURSIVE chain(id, retry_of_id, depth) AS (
        SELECT s.id, s.retry_of_id, 1
        UNION ALL
        SELECT p.id, p.retry_of_id, c.depth + 1
        FROM chain c JOIN study_sessions p ON p.id = c.retry_of_id
        WHERE c.depth < ${ATTEMPT_DEPTH_MAX}
      )
      SELECT MAX(depth)::int AS attempt FROM chain
    ) at ON TRUE`;

  const accessible = new Set(accessibleYearIds);
  return rows.map((r) => ({
    id: r.id,
    mode,
    name: r.name,
    timing: r.timing,
    timeLimitMinutes: r.timeLimitMinutes,
    shuffle: r.shuffle,
    examYearFrom: r.examYearFrom,
    examYearTo: r.examYearTo,
    typeFilters: r.typeFilters ?? [],
    kindFilters: r.kindFilters ?? [],
    modules: r.modules,
    exams: r.exams.map((e) => ({ id: e.id, label: examLabel(e) })),
    questionsCount: r.questionsCount,
    answered: r.answered,
    correct: r.correct,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    locked: !accessible.has(r.facultyYearId),
    facultyYearId: r.facultyYearId,
    attempt: r.attempt,
    matches: r.matches,
  }));
}

async function loadTypeGroups(sessionIds: string[]): Promise<Map<string, TypeGroup[]>> {
  const groups = new Map<string, TypeGroup[]>();
  if (sessionIds.length === 0) return groups;
  const rows = await prisma.$queryRaw<(TypeGroup & { sessionId: string })[]>`
    SELECT sq.session_id AS "sessionId", q.question_type::text AS "questionType",
           (q.clinical_case_id IS NOT NULL) AS "inClinicalCase", COUNT(*)::int AS "count"
    FROM session_questions sq JOIN questions q ON q.id = sq.question_id
    WHERE sq.session_id = ANY(${sessionIds}::text[])
    GROUP BY 1, 2, 3`;
  for (const { sessionId, ...group } of rows) groups.set(sessionId, [...(groups.get(sessionId) ?? []), group]);
  return groups;
}

export type HistoryLoad = { page: HistoryPage; state: HistoryState; relax: HistoryRelax[] };

/** One page of "Anciennes sessions" (sessions par questions). */
export function getQcmHistory(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
  params: Params,
): Promise<HistoryLoad> {
  return getHistory("qcm", userId, facultyId, yearId, accessibleYearIds, params);
}

/** One page of "Anciennes sessions" (sessions par examen). */
export function getExamHistory(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
  params: Params,
): Promise<HistoryLoad> {
  return getHistory("exam", userId, facultyId, yearId, accessibleYearIds, params);
}

/** One page with its facets; the state is the URL validated against the sessions. */
async function getHistory(
  mode: HistoryMode,
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
  params: Params,
): Promise<HistoryLoad> {
  const query = (first(params.q) ?? "").slice(0, HISTORY_SEARCH_MAX);
  const rows = await loadHistoryRows(userId, facultyId, yearId, accessibleYearIds, query, mode);
  const modules = historyModules(rows);
  const combos = new Set(
    rows.filter((r) => r.mode === "qcm" && r.modules.length >= 2).map((r) => comboKey(r.modules.map((m) => m.id))),
  );
  const state = historyStateFromParams(params, { moduleIds: new Set(modules.map((m) => m.id)), combos }, mode);

  const matching = sortHistory(filterHistory(rows, state), state.sort);
  const { items, page, pageCount } = historyPage(matching, state.page);
  const lockedYears = [...new Set(items.filter((r) => r.locked).map((r) => r.facultyYearId))];
  const [types, trialYears] = await Promise.all([loadTypeGroups(items.map((r) => r.id)), trialOnlyYearIds(userId, lockedYears)]);

  const sessions = items.map((row) => ({
    ...row,
    // Free trial part 2: "Activer" instead of "Renouveler" on a session of the trial's year
    fromTrial: row.locked && trialYears.has(row.facultyYearId),
    status: sessionStatus(row),
    score: sessionScore(row),
    typeCounts: countTypes(types.get(row.id) ?? []),
  }));
  return {
    page: {
      sessions,
      total: matching.length,
      totalAll: rows.length,
      page,
      pageCount,
      modules,
      facets: computeHistoryFacets(rows, state),
    },
    state: { ...state, page },
    relax: matching.length === 0 && rows.length > 0 ? historyRelaxSuggestions(rows, state) : [],
  };
}

// ------------------------------------------------------------
// Card actions (part 2). Owner + faculty checked in every statement: another
// student's id (or one of another faculty) reads as "not-found", never "forbidden".
// ------------------------------------------------------------

const ownSession = (userId: string, facultyId: string, sessionId: string) => ({
  id: sessionId,
  userId,
  facultyYear: { facultyId },
});

export type RenameOutcome = { ok: true; name: string } | { ok: false; reason: "not-found" | "stale" };

/** Name only (H4); deduped against the student's other sessions; refused when renamed meanwhile. Locked sessions too. */
export async function renameSession(
  userId: string,
  facultyId: string,
  sessionId: string,
  name: string,
  expectedName: string,
): Promise<RenameOutcome> {
  const current = await prisma.studySession.findFirst({ where: ownSession(userId, facultyId, sessionId), select: { name: true } });
  if (!current) return { ok: false, reason: "not-found" };
  if (current.name !== expectedName) return { ok: false, reason: "stale" };

  const finalName = name === expectedName ? name : await uniqueName(userId, name, sessionId);
  const { count } = await prisma.studySession.updateMany({
    where: { ...ownSession(userId, facultyId, sessionId), name: expectedName },
    data: { name: finalName },
  });
  return count === 1 ? { ok: true, name: finalName } : { ok: false, reason: "stale" };
}

export type DeleteOutcome = { ok: true } | { ok: false; reason: "not-found" };

/**
 * Hard delete (H5): course rows, exam rows and answers cascade; UserCourseStat is kept;
 * a later attempt keeps working (retry_of_id set to NULL by the foreign key).
 */
export async function deleteSession(userId: string, facultyId: string, sessionId: string): Promise<DeleteOutcome> {
  const { count } = await prisma.studySession.deleteMany({ where: ownSession(userId, facultyId, sessionId) });
  return count === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

export type RestartOutcome =
  | { ok: true; sessionId: string }
  | { ok: false; reason: "not-found" | "locked" | "empty" };

/**
 * "Nouvelle tentative" (H6, R2): a new session with the same live questions (reshuffled by units
 * when the old one was shuffled), same mode, time limit, filters, courses and exams, linked by
 * retry_of_id. The old session is never changed. Count first: 0 → nothing created.
 * Part 3: `wrong` keeps the questions graded wrong (only once they may be corrected), `flagged`
 * the flagged ones; a clinical case comes back whole.
 */
export async function restartSession(
  userId: string,
  facultyId: string,
  sessionId: string,
  variant: RestartVariant = "all",
): Promise<RestartOutcome> {
  const old = await prisma.studySession.findFirst({
    where: ownSession(userId, facultyId, sessionId),
    select: {
      id: true,
      facultyYearId: true,
      name: true,
      mode: true,
      timing: true,
      timeLimitMinutes: true,
      examYearFrom: true,
      examYearTo: true,
      typeFilters: true,
      kindFilters: true,
      shuffle: true,
      completedAt: true,
      courses: { select: { courseId: true } },
      exams: { select: { examId: true } },
    },
  });
  if (!old) return { ok: false, reason: "not-found" };
  if (!(await canOpenFacultyYear(userId, old.facultyYearId))) return { ok: false, reason: "locked" };

  // Wrong answers of an unfinished exam aren't known to the student yet: nothing to pick
  const revealed = old.completedAt !== null || old.timing === "PRACTICE";
  const picked =
    variant === "wrong"
      ? revealed
        ? Prisma.sql`(sq.answered_at IS NOT NULL AND sq.is_correct = false)`
        : Prisma.sql`FALSE`
      : variant === "flagged"
        ? Prisma.sql`sq.is_flagged`
        : Prisma.sql`TRUE`;
  const rows = await prisma.$queryRaw<RestartRow[]>`
    SELECT sq.question_id AS "questionId", q.clinical_case_id AS "clinicalCaseId",
           (q.status = 'PUBLISHED' AND q.deleted_at IS NULL) AS "live", ${picked} AS "picked"
    FROM session_questions sq JOIN questions q ON q.id = sq.question_id
    WHERE sq.session_id = ${old.id}
    ORDER BY sq.position`;
  const questionIds = restartQuestionIds(rows, old.shuffle);
  if (questionIds.length === 0) return { ok: false, reason: "empty" };

  // One nested write: the session, its filter rows and its questions, all or nothing
  const created = await prisma.studySession.create({
    data: {
      userId,
      facultyYearId: old.facultyYearId,
      name: await uniqueName(userId, restartVariantName(old.name, variant)),
      mode: old.mode,
      timing: old.timing,
      timeLimitMinutes: old.timing === "EXAM" ? old.timeLimitMinutes : null,
      examYearFrom: old.examYearFrom,
      examYearTo: old.examYearTo,
      typeFilters: old.typeFilters,
      kindFilters: old.kindFilters,
      shuffle: old.shuffle,
      questionsCount: questionIds.length,
      retryOfId: old.id,
      courses: { createMany: { data: old.courses } },
      exams: { createMany: { data: old.exams } },
      questions: { createMany: { data: questionIds.map((questionId, i) => ({ questionId, position: i + 1 })) } },
    },
    select: { id: true },
  });
  return { ok: true, sessionId: created.id };
}

// ------------------------------------------------------------
// Statistics of one session (part 3). Fixed number of queries whatever the session size:
// session + access, one grouped query, review rows (+ correct labels of the revealed ones),
// the attempt chain, and the previous attempt's answers when there is one.
// ------------------------------------------------------------

export type StatsLoad =
  | { status: "ok"; stats: SessionStats }
  | { status: "not-found" }
  /** Another faculty's URL, or the other mode's page (a session never changes mode). */
  | { status: "moved"; facultySlug: string; mode: HistoryMode };

/** Per (module, course, type, exam, exam year, confidence): every breakdown is computed from these rows. */
async function loadStatsGroups(sessionId: string): Promise<StatsGroup[]> {
  return prisma.$queryRaw<StatsGroup[]>`
    SELECT m.id AS "moduleId", m.name AS "moduleName", m.sort_order AS "moduleSort",
           c.id AS "courseId", c.name AS "courseName",
           CASE WHEN q.clinical_case_id IS NOT NULL THEN 'CAS_CLINIQUE' ELSE q.question_type::text END AS "kind",
           e.id AS "examId", e.exam_year AS "examYear", sq.confidence::text AS "confidence",
           COUNT(*)::int AS "total",
           COUNT(sq.answered_at)::int AS "answered",
           COUNT(*) FILTER (WHERE sq.answered_at IS NOT NULL AND sq.is_correct = true)::int AS "correct",
           COUNT(*) FILTER (WHERE sq.answered_at IS NOT NULL AND sq.is_correct = false)::int AS "wrong",
           COALESCE(SUM(sq.time_spent_sec) FILTER (WHERE sq.answered_at IS NOT NULL), 0)::int AS "timeSec",
           COUNT(sq.time_spent_sec) FILTER (WHERE sq.answered_at IS NOT NULL)::int AS "timedCount",
           COUNT(*) FILTER (WHERE sq.is_flagged)::int AS "flagged"
    FROM session_questions sq
    JOIN questions q ON q.id = sq.question_id
    JOIN courses c ON c.id = q.course_id
    JOIN modules m ON m.id = c.module_id
    JOIN exams e ON e.id = q.exam_id
    WHERE sq.session_id = ${sessionId}
    GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9`;
}

type RevealRule = { timing: HistoryTiming; completedAt: string | null };

/** Every question in session order; the correct labels only of those the student may see corrected. */
async function loadReviewRows(sessionId: string, rule: RevealRule): Promise<ReviewRow[]> {
  const rows = await prisma.sessionQuestion.findMany({
    where: { sessionId },
    orderBy: { position: "asc" },
    select: {
      position: true,
      questionId: true,
      selectedOptions: true,
      answeredAt: true,
      isCorrect: true,
      isFlagged: true,
      question: {
        select: {
          questionType: true,
          clinicalCaseId: true,
          statement: true,
          course: { select: { name: true } },
          exam: { select: { id: true, examYear: true, period: true, kind: true, module: { select: { name: true } } } },
        },
      },
    },
  });
  const revealedIds = rows.filter((r) => isRevealed(rule, r.answeredAt !== null)).map((r) => r.questionId);
  const correct =
    revealedIds.length > 0
      ? await prisma.option.findMany({ where: { questionId: { in: revealedIds }, isCorrect: true }, select: { questionId: true, label: true } })
      : [];
  const labels = new Map<string, string[]>(revealedIds.map((id) => [id, []]));
  for (const o of correct) labels.get(o.questionId)?.push(o.label);

  return rows.map((r) => {
    const q = r.question;
    const answered = r.answeredAt !== null;
    const correctLabels = labels.get(r.questionId);
    return {
      position: r.position,
      number: `Q${r.position}`,
      examId: q.exam.id,
      kind: q.clinicalCaseId ? "CAS_CLINIQUE" : q.questionType,
      courseName: q.course.name,
      examLabel: examLabel({ ...q.exam, moduleName: q.exam.module.name }),
      excerpt: excerpt(q.statement, 160),
      flagged: r.isFlagged,
      selected: answered ? [...r.selectedOptions].sort() : [],
      correctLabels: correctLabels ? correctLabels.sort() : null,
      result: reviewResult(answered, correctLabels !== undefined, r.isCorrect),
    };
  });
}

interface ChainRow {
  id: string;
  name: string;
  createdAt: Date;
  questionsCount: number;
  answered: number;
  correct: number;
  timing: HistoryTiming;
  completedAt: Date | null;
  retryOfId: string | null;
  depth: number | null;
}

/** The whole retry tree of the session (its first attempt and every attempt made from it), depth ≤ 20. */
async function loadAttemptChain(userId: string, sessionId: string, mode: HistoryMode): Promise<ChainRow[]> {
  const sessionMode = mode === "exam" ? "BY_EXAM" : "BY_QCM";
  return prisma.$queryRaw<ChainRow[]>`
    WITH RECURSIVE up(id, retry_of_id, depth) AS (
      SELECT id, retry_of_id, 0 FROM study_sessions WHERE id = ${sessionId} AND user_id = ${userId}
      UNION ALL
      SELECT p.id, p.retry_of_id, u.depth + 1
      FROM up u JOIN study_sessions p ON p.id = u.retry_of_id AND p.user_id = ${userId}
      WHERE u.depth < ${ATTEMPT_DEPTH_MAX}
    ),
    root AS (SELECT id FROM up ORDER BY depth DESC LIMIT 1),
    down(id, depth) AS (
      SELECT id, 0 FROM root
      UNION ALL
      SELECT c.id, d.depth + 1
      FROM down d JOIN study_sessions c ON c.retry_of_id = d.id AND c.user_id = ${userId}
      WHERE d.depth < ${ATTEMPT_DEPTH_MAX}
    )
    SELECT s.id, s.name, s.created_at AS "createdAt", s.questions_count AS "questionsCount",
           (SELECT COUNT(sq.answered_at)::int FROM session_questions sq WHERE sq.session_id = s.id) AS "answered",
           s.correct_count AS "correct", s.timing::text AS "timing", s.completed_at AS "completedAt",
           s.retry_of_id AS "retryOfId", down.depth::int AS "depth"
    FROM down JOIN study_sessions s ON s.id = down.id
    WHERE s.mode = ${sessionMode}::"SessionMode"
    ORDER BY s.created_at, s.id`;
}

/** Graded answers of two sessions (question → correct?), each with its own reveal rule. */
async function loadGradedAnswers(rules: Map<string, RevealRule>): Promise<Map<string, Map<string, boolean | null>>> {
  const ids = [...rules.keys()];
  const rows = await prisma.sessionQuestion.findMany({
    where: { sessionId: { in: ids } },
    select: { sessionId: true, questionId: true, answeredAt: true, isCorrect: true },
  });
  const out = new Map(ids.map((id) => [id, new Map<string, boolean | null>()]));
  for (const r of rows) {
    const rule = rules.get(r.sessionId);
    const graded = rule && r.answeredAt !== null && isRevealed(rule, true) ? r.isCorrect : null;
    out.get(r.sessionId)?.set(r.questionId, graded);
  }
  return out;
}

const STATS_SESSION_SELECT = {
  id: true,
  name: true,
  timing: true,
  timeLimitMinutes: true,
  shuffle: true,
  examYearFrom: true,
  examYearTo: true,
  typeFilters: true,
  kindFilters: true,
  questionsCount: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  retryOfId: true,
  facultyYearId: true,
  mode: true,
  courses: { select: { course: { select: { module: { select: { id: true, name: true, sortOrder: true } } } } } },
  exams: {
    select: {
      exam: { select: { id: true, examYear: true, period: true, kind: true, module: { select: { id: true, name: true, sortOrder: true } } } },
    },
  },
  facultyYear: { select: { facultyId: true, faculty: { select: { slug: true } }, studyYear: { select: { slug: true } } } },
} satisfies Prisma.StudySessionSelect;

function chainScore(row: ChainRow): number | null {
  return sessionScore({ answered: row.answered, correct: row.correct, timing: row.timing, completedAt: row.completedAt?.toISOString() ?? null });
}

/**
 * Statistics page of one session of `mode`. Another student's id → not-found; a session of another
 * faculty, or of the other mode, → moved to its own page (like the player). Locked sessions are readable.
 */
export async function getSessionStats(userId: string, facultySlug: string, sessionId: string, mode: HistoryMode = "qcm"): Promise<StatsLoad> {
  const s = await prisma.studySession.findFirst({ where: { id: sessionId, userId }, select: STATS_SESSION_SELECT });
  if (!s) return { status: "not-found" };
  const ownMode: HistoryMode = s.mode === "BY_EXAM" ? "exam" : "qcm";
  if (s.facultyYear.faculty.slug !== facultySlug || ownMode !== mode) {
    return { status: "moved", facultySlug: s.facultyYear.faculty.slug, mode: ownMode };
  }

  const rule: RevealRule = { timing: s.timing, completedAt: s.completedAt?.toISOString() ?? null };
  const scoreVisible = canShowScore(rule);
  const [accessible, rawGroups, review, chain] = await Promise.all([
    getAccessibleFacultyYearIds(userId, s.facultyYear.facultyId),
    loadStatsGroups(s.id),
    loadReviewRows(s.id, rule),
    loadAttemptChain(userId, s.id, mode),
  ]);
  const groups = scoreVisible ? rawGroups : hideResults(rawGroups);
  const totals = statsTotals(groups);

  const parent = s.retryOfId ? chain.find((c) => c.id === s.retryOfId) : undefined;
  let progress = null;
  if (parent && scoreVisible) {
    const graded = await loadGradedAnswers(
      new Map([
        [parent.id, { timing: parent.timing, completedAt: parent.completedAt?.toISOString() ?? null }],
        [s.id, rule],
      ]),
    );
    progress = attemptProgress(graded.get(parent.id) ?? new Map(), graded.get(s.id) ?? new Map());
  }

  // Exam sessions: their exams in the chosen order, and the review numbered "Examen 2 · Q 14"
  const exams = examOrderOf(
    s.exams.map(({ exam: e }) => ({ id: e.id, label: examLabel({ ...e, moduleName: e.module.name }), module: e.module })),
    review,
  );
  if (mode === "exam") {
    const numbers = reviewNumbers(review, exams.map((e) => e.id));
    review.forEach((r, i) => (r.number = numbers[i]));
  }

  const modules = new Map<string, HistoryModuleRef>();
  const moduleSources = mode === "exam" ? exams.map((e) => e.module) : s.courses.map(({ course }) => course.module);
  for (const m of moduleSources) modules.set(m.id, { id: m.id, name: m.name, sort: m.sortOrder });
  // Sessions without course rows fall back to the modules of their questions (part 1 rule)
  if (modules.size === 0) for (const g of rawGroups) modules.set(g.moduleId, { id: g.moduleId, name: g.moduleName, sort: g.moduleSort });

  const row: HistoryRow = {
    id: s.id,
    mode,
    name: s.name,
    timing: s.timing,
    timeLimitMinutes: s.timeLimitMinutes,
    shuffle: s.shuffle,
    examYearFrom: s.examYearFrom,
    examYearTo: s.examYearTo,
    typeFilters: s.typeFilters ?? [],
    kindFilters: s.kindFilters ?? [],
    modules: [...modules.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "fr")),
    exams: exams.map((e) => ({ id: e.id, label: e.label })),
    questionsCount: s.questionsCount,
    answered: totals.answered,
    correct: totals.correct,
    completedAt: rule.completedAt,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    locked: !accessible.includes(s.facultyYearId),
    facultyYearId: s.facultyYearId,
    // Same count as the list: this session's depth from its first attempt, + 1
    attempt: (chain.find((c) => c.id === s.id)?.depth ?? 0) + 1,
    matches: true,
  };

  return {
    status: "ok",
    stats: {
      session: { ...row, status: sessionStatus(row), score: sessionScore(row), typeCounts: typeCountsOf(rawGroups) },
      scoreVisible,
      totals,
      breakdowns: shapeBreakdowns(groups, scoreVisible, mode === "exam" ? row.exams : undefined),
      confidence: scoreVisible ? confidenceSummary(groups) : null,
      review,
      attempts:
        chain.length >= 2
          ? chain.map((c) => ({
              id: c.id,
              name: c.name,
              createdAt: c.createdAt.toISOString(),
              questionsCount: c.questionsCount,
              answered: c.answered,
              score: chainScore(c),
              current: c.id === s.id,
            }))
          : [],
      progress,
      yearSlug: s.facultyYear.studyYear.slug,
    },
  };
}
