import "server-only";

import { cache } from "react";

import { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { examLabel } from "@/lib/sessions/exams";
import { awaitingReviewWhere } from "@/server/admin/question-bank";

/** Items waiting for a staff member: receipts to review (admins) and open reports on questions. */
export interface StaffCounts {
  receipts: number;
  reports: number;
  /** Open reports per faculty slug (the sidebar badge inside a faculty); sub admins: on their own questions. */
  reportsByFaculty: Record<string, number>;
  /** Sub admins: their drafts sent back by an admin, in all their faculties and per faculty slug. */
  sentBack: number;
  sentBackByFaculty: Record<string, number>;
  /** Admins: open requests for a missing exam or course (workspace part 5), in all faculties and per faculty slug. */
  requests: number;
  requestsByFaculty: Record<string, number>;
  /**
   * Comments with open alerts (comments part 2; sub admins: on their own questions) plus reported
   * student profiles (part 6), per faculty slug.
   */
  comments: number;
  commentsByFaculty: Record<string, number>;
}

const NO_COUNTS: StaffCounts = { receipts: 0, reports: 0, reportsByFaculty: {}, sentBack: 0, sentBackByFaculty: {}, requests: 0, requestsByFaculty: {}, comments: 0, commentsByFaculty: {} };

/** Prisma filter: questions of exams in a faculty this sub admin is assigned to (F4). */
export function inAssignedFaculties(userId: string) {
  return { exam: { module: { facultyYear: { faculty: { staff: { some: { userId } } } } } } } as const;
}

/** Prisma filter: a sub admin's own, not deleted questions in their assigned faculties. */
export function ownQuestions(userId: string) {
  return { createdById: userId, deletedAt: null, ...inAssignedFaculties(userId) } as const;
}

/**
 * Admins: every pending receipt and open report. Sub admins: open reports on their own
 * questions in their assigned faculties. Students: nothing (no query). Once per request
 * (switcher, sidebar, home).
 */
export const getStaffCounts = cache(async (userId: string, role: Role): Promise<StaffCounts> => {
  if (role === "USER") return NO_COUNTS;
  if (role === "ADMIN") {
    const [receipts, byFaculty, requestRows, commentRows] = await Promise.all([
      prisma.paymentProof.count({ where: { status: "PENDING" } }),
      // Every faculty's open reports at once: their sum is the switcher's total
      prisma.$queryRaw<{ slug: string; n: number }[]>`
        SELECT f.slug, COUNT(*)::int AS n
        FROM question_reports r
        JOIN questions q ON q.id = r.question_id
        JOIN exams e ON e.id = q.exam_id
        JOIN modules m ON m.id = e.module_id
        JOIN faculty_years fy ON fy.id = m.faculty_year_id
        JOIN faculties f ON f.id = fy.faculty_id
        WHERE r.status = 'OPEN' AND q.deleted_at IS NULL
        GROUP BY 1`,
      prisma.$queryRaw<{ slug: string; n: number }[]>`
        SELECT f.slug, COUNT(*)::int AS n
        FROM content_requests cr JOIN faculties f ON f.id = cr.faculty_id
        WHERE cr.status = 'OPEN'
        GROUP BY 1`,
      commentAlertsByFaculty(null),
    ]);
    const sum = (rows: { n: number }[]) => rows.reduce((s, r) => s + r.n, 0);
    return {
      receipts,
      reports: sum(byFaculty),
      reportsByFaculty: Object.fromEntries(byFaculty.map((r) => [r.slug, r.n])),
      sentBack: 0,
      sentBackByFaculty: {},
      requests: sum(requestRows),
      requestsByFaculty: Object.fromEntries(requestRows.map((r) => [r.slug, r.n])),
      comments: sum(commentRows),
      commentsByFaculty: Object.fromEntries(commentRows.map((r) => [r.slug, r.n])),
    };
  }
  const [reportRows, sentBackRows, commentRows] = await Promise.all([
    // Open reports on their own questions per assigned faculty (the "Signalements" badge of each one)
    prisma.$queryRaw<{ slug: string; n: number }[]>`
      SELECT f.slug, COUNT(*)::int AS n
      FROM question_reports r
      JOIN questions q ON q.id = r.question_id
      JOIN exams e ON e.id = q.exam_id
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      JOIN faculties f ON f.id = fy.faculty_id
      JOIN staff_faculties sf ON sf.faculty_id = f.id AND sf.user_id = ${userId}
      WHERE r.status = 'OPEN' AND q.created_by_id = ${userId} AND q.deleted_at IS NULL
      GROUP BY 1`,
    // Their sent-back drafts per assigned faculty (the "Mes questions" badge of each one)
    prisma.$queryRaw<{ slug: string; n: number }[]>`
      SELECT f.slug, COUNT(*)::int AS n
      FROM questions q
      JOIN exams e ON e.id = q.exam_id
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      JOIN faculties f ON f.id = fy.faculty_id
      JOIN staff_faculties sf ON sf.faculty_id = f.id AND sf.user_id = ${userId}
      WHERE q.created_by_id = ${userId} AND q.deleted_at IS NULL AND q.status = 'DRAFT' AND q.review_note IS NOT NULL
      GROUP BY 1`,
    commentAlertsByFaculty(userId),
  ]);
  return {
    receipts: 0,
    reports: reportRows.reduce((sum, r) => sum + r.n, 0),
    reportsByFaculty: Object.fromEntries(reportRows.map((r) => [r.slug, r.n])),
    sentBack: sentBackRows.reduce((sum, r) => sum + r.n, 0),
    sentBackByFaculty: Object.fromEntries(sentBackRows.map((r) => [r.slug, r.n])),
    requests: 0,
    requestsByFaculty: {},
    comments: commentRows.reduce((sum, r) => sum + r.n, 0),
    commentsByFaculty: Object.fromEntries(commentRows.map((r) => [r.slug, r.n])),
  };
});

/**
 * Comments with open alerts per faculty slug (the "Commentaires" badge). `ownerId`: a sub
 * admin's own questions, in their assigned faculties only.
 */
function commentAlertsByFaculty(ownerId: string | null) {
  const own = ownerId
    ? Prisma.sql`JOIN staff_faculties sf ON sf.faculty_id = f.id AND sf.user_id = ${ownerId} WHERE q.created_by_id = ${ownerId} AND`
    : Prisma.sql`WHERE`;
  // Reported profiles (comments part 6) count too: a sub admin handles every one of their faculties
  const assigned = ownerId ? Prisma.sql`JOIN staff_faculties sf ON sf.faculty_id = f.id AND sf.user_id = ${ownerId}` : Prisma.empty;
  return prisma.$queryRaw<{ slug: string; n: number }[]>`
    SELECT slug, SUM(n)::int AS n FROM (
      SELECT f.slug, COUNT(*)::int AS n
      FROM question_comments c
      JOIN questions q ON q.id = c.question_id
      JOIN exams e ON e.id = q.exam_id
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      JOIN faculties f ON f.id = fy.faculty_id
      ${own} c.report_count > 0 AND c.deleted_at IS NULL AND q.deleted_at IS NULL
      GROUP BY 1
      UNION ALL
      SELECT f.slug, COUNT(DISTINCT pr.profile_user_id)::int AS n
      FROM profile_reports pr
      JOIN users u ON u.id = pr.profile_user_id
      JOIN faculties f ON f.id = pr.faculty_id
      ${assigned}
      WHERE pr.status = 'OPEN' AND u.role = 'USER'
      GROUP BY 1
    ) t
    GROUP BY 1`;
}

/** The view switcher's badge: everything waiting for this staff member. */
export function staffBadge(counts: StaffCounts): number {
  return counts.receipts + counts.reports + counts.sentBack + counts.requests + counts.comments;
}

export interface StaffUser {
  id: string;
  name: string;
  firstName: string;
  email: string;
  image: string | null;
  role: Role;
}

/** The menu and greeting data of a staff shell; null when the account was deleted (`accountGone()`). */
export const getStaffUser = cache(async (userId: string): Promise<StaffUser | null> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, image: true, role: true },
  });
  if (!user) return null;
  const name = user.name ?? user.email.split("@")[0];
  return { id: userId, name, firstName: name.split(" ")[0], email: user.email, image: user.image, role: user.role };
});

export interface AdminHomeData {
  receipts: number;
  reports: number;
  /** Drafts waiting for review (not the ones sent back to their author). */
  drafts: number;
  /** Open requests of the faculty's sub admins for a missing exam or course. */
  requests: number;
  /** Comments with open alerts (comments part 2). */
  comments: number;
}

/** One faculty's admin home: its pending receipts, open reports, drafts and requests. */
export async function getAdminHomeData(facultyId: string): Promise<AdminHomeData> {
  const inFaculty = { exam: { module: { facultyYear: { facultyId } } } };
  const [receipts, reports, drafts, requests, comments] = await Promise.all([
    prisma.paymentProof.count({ where: { status: "PENDING", facultyYear: { facultyId } } }),
    prisma.questionReport.count({ where: { status: "OPEN", question: { deletedAt: null, ...inFaculty } } }),
    // The review queue's count: sent-back drafts wait for their author, unsent ones are still being typed
    prisma.question.count({ where: awaitingReviewWhere(facultyId) }),
    prisma.contentRequest.count({ where: { facultyId, status: "OPEN" } }),
    prisma.questionComment.count({ where: { reportCount: { gt: 0 }, deletedAt: null, question: { deletedAt: null, ...inFaculty } } }),
  ]);
  return { receipts, reports, drafts, requests, comments };
}

/** A card of `/redaction`: one assigned faculty with the staff member's own questions there. */
export interface EditorFacultyCard {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  code: string;
  color: string;
  emblemKey: string | null;
  isActive: boolean;
  drafts: number;
  published: number;
  reports: number;
}

/** The faculties this staff member works on (ids from `getStaffFacultyIds`), in picker order, with their own counts: one query. */
export async function getEditorFacultyCards(userId: string, facultyIds: string[]): Promise<EditorFacultyCard[]> {
  if (facultyIds.length === 0) return [];
  return prisma.$queryRaw<EditorFacultyCard[]>`
    SELECT f.id, f.slug, f.name, f.full_name AS "fullName", f.code, f.color, f.emblem_key AS "emblemKey", f.is_active AS "isActive",
           COALESCE(q.drafts, 0)::int AS "drafts",
           COALESCE(q.published, 0)::int AS "published",
           COALESCE(q.reports, 0)::int AS "reports"
    FROM faculties f
    LEFT JOIN LATERAL (
      SELECT COUNT(*) FILTER (WHERE qq.status = 'DRAFT') AS drafts,
             COUNT(*) FILTER (WHERE qq.status = 'PUBLISHED') AS published,
             SUM((SELECT COUNT(*) FROM question_reports r WHERE r.question_id = qq.id AND r.status = 'OPEN')) AS reports
      FROM questions qq
      JOIN exams e ON e.id = qq.exam_id
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      WHERE fy.faculty_id = f.id AND qq.created_by_id = ${userId} AND qq.deleted_at IS NULL
    ) q ON true
    WHERE f.id = ANY(${facultyIds})
    ORDER BY f.sort_order, f.name`;
}

export interface EditorLastExam {
  id: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  label: string;
  /** This staff member's questions in that exam. */
  questions: number;
}

export interface EditorHomeData {
  drafts: number;
  published: number;
  reports: number;
  /** Their drafts an admin sent back with a comment. */
  sentBack: number;
  /** Comments with open alerts on their questions (comments part 2). */
  comments: number;
  /** The exam they last added or edited a question in. */
  lastExam: EditorLastExam | null;
}

/** One faculty's workspace home (`/redaction/<slug>`): counts of the user's own questions there. */
export async function getEditorHomeData(userId: string, facultyId: string): Promise<EditorHomeData> {
  const mine = { createdById: userId, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } };
  const [byStatus, ownReports, sentBack, comments, last] = await Promise.all([
    prisma.question.groupBy({ by: ["status"], where: mine, _count: { _all: true } }),
    prisma.questionReport.count({ where: { status: "OPEN", question: mine } }),
    prisma.question.count({ where: { ...mine, status: "DRAFT", reviewNote: { not: null } } }),
    prisma.questionComment.count({ where: { reportCount: { gt: 0 }, deletedAt: null, question: mine } }),
    prisma.question.findFirst({
      where: mine,
      orderBy: { updatedAt: "desc" },
      select: {
        examId: true,
        exam: {
          select: { examYear: true, period: true, kind: true, module: { select: { name: true } } },
        },
      },
    }),
  ]);

  const count = (status: "DRAFT" | "PUBLISHED") => byStatus.find((g) => g.status === status)?._count._all ?? 0;
  const lastExam = last
    ? {
        id: last.examId,
        label: examLabel({ moduleName: last.exam.module.name, examYear: last.exam.examYear, period: last.exam.period, kind: last.exam.kind }),
        questions: await prisma.question.count({ where: { ...mine, examId: last.examId } }),
      }
    : null;

  return { drafts: count("DRAFT"), published: count("PUBLISHED"), reports: ownReports, sentBack, comments, lastExam };
}
