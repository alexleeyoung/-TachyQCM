import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { likeContains } from "@/lib/admin/question-bank";
import { prisma } from "@/lib/prisma";
import { countTypes, type TypeGroup } from "@/lib/question-types";
import { searchTerms } from "@/lib/sessions/exam-filters";
import {
  HISTORY_SEARCH_MAX,
  comboKey,
  computeHistoryFacets,
  filterHistory,
  historyModules,
  historyPage,
  historyRelaxSuggestions,
  historyStateFromParams,
  type HistoryRelax,
  sessionScore,
  sessionStatus,
  sortHistory,
} from "@/lib/sessions/history";
import { first, type Params } from "@/lib/sessions/url";
import type { HistoryModuleRef, HistoryPage, HistoryRow, HistoryState, HistoryTiming } from "@/types/session-history";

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
  questionsCount: number;
  answered: number;
  correct: number;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  facultyYearId: string;
  matches: boolean;
}

/** Every word in the session name, a chosen course or its module (accent- and case-insensitive). */
function searchCondition(query: string): Prisma.Sql {
  const terms = searchTerms(query);
  if (terms.length === 0) return Prisma.sql`TRUE`;
  return Prisma.join(
    terms.map((term) => {
      const pattern = Prisma.sql`unaccent(${likeContains(term)})`;
      return Prisma.sql`(unaccent(lower(s.name)) LIKE ${pattern}
        OR EXISTS (SELECT 1 FROM session_courses sc JOIN courses c ON c.id = sc.course_id JOIN modules m ON m.id = c.module_id
                   WHERE sc.session_id = s.id
                     AND (unaccent(lower(c.name)) LIKE ${pattern} OR unaccent(lower(m.name)) LIKE ${pattern})))`;
    }),
    " AND ",
  );
}

/**
 * The student's QCM sessions of this faculty: the selected year's, plus the locked ones of
 * expired years (decision H2: the year card only offers open years). Light rows, one query.
 * Modules come from the chosen courses; a session without course rows falls back to its questions.
 */
export async function loadHistoryRows(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
  query: string,
): Promise<HistoryRow[]> {
  const rows = await prisma.$queryRaw<RawRow[]>`
    WITH s AS (
      SELECT ss.* FROM study_sessions ss
      JOIN faculty_years fy ON fy.id = ss.faculty_year_id AND fy.faculty_id = ${facultyId}
      WHERE ss.user_id = ${userId} AND ss.mode = 'BY_QCM'
        AND (ss.faculty_year_id = ${yearId}::text OR ss.faculty_year_id <> ALL(${accessibleYearIds}::text[]))
    ),
    sm AS (
      SELECT x.session_id,
             json_agg(json_build_object('id', m.id, 'name', m.name, 'sort', m.sort_order) ORDER BY m.sort_order, m.name) AS modules
      FROM (
        SELECT DISTINCT sc.session_id, c.module_id
        FROM s JOIN session_courses sc ON sc.session_id = s.id JOIN courses c ON c.id = sc.course_id
        UNION
        SELECT DISTINCT sq.session_id, c.module_id
        FROM s JOIN session_questions sq ON sq.session_id = s.id
        JOIN questions q ON q.id = sq.question_id JOIN courses c ON c.id = q.course_id
        WHERE NOT EXISTS (SELECT 1 FROM session_courses sc2 WHERE sc2.session_id = s.id)
      ) x
      JOIN modules m ON m.id = x.module_id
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
           s.questions_count AS "questionsCount", COALESCE(sa.answered, 0) AS "answered", s.correct_count AS "correct",
           s.completed_at AS "completedAt", s.created_at AS "createdAt", s.updated_at AS "updatedAt",
           s.faculty_year_id AS "facultyYearId", (${searchCondition(query)}) AS "matches"
    FROM s
    LEFT JOIN sm ON sm.session_id = s.id
    LEFT JOIN sa ON sa.session_id = s.id`;

  const accessible = new Set(accessibleYearIds);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    timing: r.timing,
    timeLimitMinutes: r.timeLimitMinutes,
    shuffle: r.shuffle,
    examYearFrom: r.examYearFrom,
    examYearTo: r.examYearTo,
    typeFilters: r.typeFilters ?? [],
    kindFilters: r.kindFilters ?? [],
    modules: r.modules,
    questionsCount: r.questionsCount,
    answered: r.answered,
    correct: r.correct,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    locked: !accessible.has(r.facultyYearId),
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

/** One page of "Anciennes sessions" with its facets; the state is the URL validated against the sessions. */
export async function getQcmHistory(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
  params: Params,
): Promise<{ page: HistoryPage; state: HistoryState; relax: HistoryRelax[] }> {
  const query = (first(params.q) ?? "").slice(0, HISTORY_SEARCH_MAX);
  const rows = await loadHistoryRows(userId, facultyId, yearId, accessibleYearIds, query);
  const modules = historyModules(rows);
  const combos = new Set(rows.filter((r) => r.modules.length >= 2).map((r) => comboKey(r.modules.map((m) => m.id))));
  const state = historyStateFromParams(params, { moduleIds: new Set(modules.map((m) => m.id)), combos });

  const matching = sortHistory(filterHistory(rows, state), state.sort);
  const { items, page, pageCount } = historyPage(matching, state.page);
  const types = await loadTypeGroups(items.map((r) => r.id));

  const sessions = items.map((row) => ({
    ...row,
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
