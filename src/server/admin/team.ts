import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { authorName } from "@/lib/admin/authors";
import { cleanName, nameKey } from "@/lib/admin/courses";
import { algiersDayStart } from "@/lib/admin/question-bank";
import { fillWeeks, HANDLED_REQUESTS_SHOWN, lastWeeks, monthStartDay, REQUEST_NEWS_DAYS, requestLabel } from "@/lib/admin/team";
import type { Role } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import type { ContentRequestInput } from "@/lib/validations/admin/team";
import { writeAudit, writeAudits } from "@/server/audit";
import { createCourses } from "@/server/admin/modules";
import { findExamByKey } from "@/server/admin/exams";
import { assertExamIn, assertModuleIn, NOT_IN_FACULTY } from "@/server/admin/scope";
import type { ContentRequestRow, RequestLists, TeamMemberRef, TeamMemberStats, TeamPage } from "@/types/admin-team";

type Tx = Prisma.TransactionClient;

interface Actor {
  id: string;
  role: Role;
}

const TX = { timeout: 15_000 };

export const NOT_IN_TEAM = "Ce sous-admin ne fait pas partie de l'équipe de cette faculté.";
export const NOT_YOUR_ASSIGNMENT = "Cet examen ne t'est pas attribué.";
export const REQUEST_HANDLED = "Cette demande a déjà été traitée. Recharge la page.";
export const EXAM_EXISTS = "Cet examen existe déjà : tu peux y saisir tes questions.";
export const COURSE_EXISTS = "Ce cours existe déjà dans ce module.";

// ------------------------------------------------------------
// Team members
// ------------------------------------------------------------

/** The faculty's sub admins (their `StaffFaculty` rows), oldest assignment first. */
export async function listTeamMembers(facultyId: string, db: Tx | typeof prisma = prisma): Promise<TeamMemberRef[]> {
  const rows = await db.staffFaculty.findMany({
    where: { facultyId, user: { role: "SUB_ADMIN" } },
    orderBy: { createdAt: "asc" },
    select: { user: { select: { id: true, name: true, email: true } } },
  });
  return rows.map(({ user }) => ({ id: user.id, name: user.name ?? user.email.split("@")[0], email: user.email }));
}

// ------------------------------------------------------------
// Assignments (T1)
// ------------------------------------------------------------

/**
 * Gives these exams of the faculty to one sub admin of its team. An exam held by someone
 * else moves to them (one owner at a time); one they already hold stays as it is.
 * One `UPDATE exam { assignedTo }` audit row per exam that changed.
 */
export async function assignExams(actorId: string, facultyId: string, userId: string, examIds: readonly string[], now: Date = new Date()): Promise<{ assigned: number }> {
  const ids = [...new Set(examIds)];
  return prisma.$transaction(async (tx) => {
    const member = await tx.staffFaculty.findFirst({ where: { facultyId, userId, user: { role: "SUB_ADMIN" } }, select: { userId: true } });
    if (!member) throw new AdminError(NOT_IN_TEAM);
    const exams = await tx.exam.findMany({
      where: { id: { in: ids }, module: { facultyYear: { facultyId } } },
      select: { id: true, assignment: { select: { userId: true, doneAt: true } } },
    });
    if (exams.length !== ids.length) throw new AdminError(NOT_IN_FACULTY);

    const changed = exams.filter((e) => e.assignment?.userId !== userId);
    for (const exam of changed) {
      await tx.examAssignment.upsert({
        where: { examId: exam.id },
        create: { examId: exam.id, userId, assignedById: actorId, createdAt: now },
        update: { userId, assignedById: actorId, createdAt: now, doneAt: null },
        select: { examId: true },
      });
    }
    await writeAudits(
      tx,
      changed.map((e) => ({
        actorId,
        action: "UPDATE" as const,
        entityType: "exam",
        entityId: e.id,
        facultyId,
        before: { assignedTo: e.assignment?.userId ?? null },
        after: { assignedTo: userId },
      })),
    );
    return { assigned: changed.length };
  }, TX);
}

/** "Retirer l'attribution": nobody holds the exam any more. */
export async function unassignExam(actorId: string, facultyId: string, examId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await assertExamIn(tx, facultyId, examId);
    const removed = await tx.examAssignment.findUnique({ where: { examId }, select: { userId: true } });
    if (!removed) throw new AdminError("Cet examen n'est plus attribué. Recharge la page.");
    await tx.examAssignment.delete({ where: { examId }, select: { examId: true } });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "exam", entityId: examId, facultyId, before: { assignedTo: removed.userId }, after: { assignedTo: null } });
  }, TX);
}

/** "Terminé" / "Rouvrir": the assignee (or an admin) marks the exam done or not. */
export async function setAssignmentDone(actor: Actor, facultyId: string, examId: string, done: boolean, now: Date = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await assertExamIn(tx, facultyId, examId);
    const assignment = await tx.examAssignment.findUnique({ where: { examId }, select: { userId: true, doneAt: true } });
    if (!assignment || (actor.role !== "ADMIN" && assignment.userId !== actor.id)) throw new AdminError(NOT_YOUR_ASSIGNMENT);
    if ((assignment.doneAt !== null) === done) return; // already so (a second click)
    await tx.examAssignment.update({ where: { examId }, data: { doneAt: done ? now : null }, select: { examId: true } });
    await writeAudit(tx, { actorId: actor.id, action: "UPDATE", entityType: "exam", entityId: examId, facultyId, before: { assignmentDone: !done }, after: { assignmentDone: done } });
  }, TX);
}

// ------------------------------------------------------------
// Requests (T3)
// ------------------------------------------------------------

const REQUEST_SELECT = {
  id: true,
  kind: true,
  moduleId: true,
  examKind: true,
  examYear: true,
  period: true,
  courseName: true,
  note: true,
  status: true,
  responseNote: true,
  resultId: true,
  createdAt: true,
  handledAt: true,
  module: { select: { name: true, facultyYearId: true, facultyYear: { select: { studyYear: { select: { name: true } } } } } },
  requestedBy: { select: { id: true, name: true, email: true } },
  handledBy: { select: { name: true, email: true } },
} satisfies Prisma.ContentRequestSelect;

type RequestRaw = Prisma.ContentRequestGetPayload<{ select: typeof REQUEST_SELECT }>;

function toRequestRow(r: RequestRaw): ContentRequestRow {
  return {
    id: r.id,
    kind: r.kind,
    moduleId: r.moduleId,
    moduleName: r.module.name,
    studyYearName: r.module.facultyYear.studyYear.name,
    facultyYearId: r.module.facultyYearId,
    examKind: r.examKind,
    examYear: r.examYear,
    period: r.period,
    courseName: r.courseName,
    note: r.note,
    status: r.status,
    requestedBy: r.requestedBy ? { id: r.requestedBy.id, name: authorName(r.requestedBy), email: r.requestedBy.email } : null,
    handledByName: r.handledBy ? authorName(r.handledBy) : null,
    responseNote: r.responseNote,
    resultId: r.resultId,
    createdAt: r.createdAt.toISOString(),
    handledAt: r.handledAt?.toISOString() ?? null,
  };
}

/**
 * "Demander un examen / un cours": refused when it already exists, or when an open request
 * asks for the same thing (one lock per module, so two clicks at once give one request).
 */
export async function createContentRequest(actor: Actor, facultyId: string, input: ContentRequestInput): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    await assertModuleIn(tx, facultyId, input.moduleId);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`request:${input.moduleId}`}))`;
    const open = await tx.contentRequest.findMany({
      where: { moduleId: input.moduleId, kind: input.kind, status: "OPEN" },
      select: { examKind: true, examYear: true, period: true, courseName: true, requestedBy: { select: { name: true, email: true } } },
    });
    const already = (found: (typeof open)[number] | undefined) => {
      if (!found) return;
      throw new AdminError(`Déjà demandé${found.requestedBy ? ` par ${authorName(found.requestedBy)}` : ""} : un admin va s'en occuper.`);
    };

    let data: Prisma.ContentRequestUncheckedCreateInput;
    if (input.kind === "EXAM") {
      const key = { moduleId: input.moduleId, kind: input.examKind, examYear: input.examYear, period: input.period };
      if (await findExamByKey(facultyId, key, undefined, tx)) throw new AdminError(EXAM_EXISTS);
      already(open.find((r) => r.examKind === input.examKind && r.examYear === input.examYear && r.period === input.period));
      data = { facultyId, kind: "EXAM", moduleId: input.moduleId, examKind: input.examKind, examYear: input.examYear, period: input.period, note: input.note, requestedById: actor.id };
    } else {
      const name = cleanName(input.courseName);
      const courses = await tx.course.findMany({ where: { moduleId: input.moduleId }, select: { name: true } });
      if (courses.some((c) => nameKey(c.name) === nameKey(name))) throw new AdminError(COURSE_EXISTS);
      already(open.find((r) => r.courseName !== null && nameKey(r.courseName) === nameKey(name)));
      data = { facultyId, kind: "COURSE", moduleId: input.moduleId, courseName: name, note: input.note, requestedById: actor.id };
    }

    const created = await tx.contentRequest.create({ data, select: { id: true } });
    const after = {
      kind: input.kind,
      moduleId: input.moduleId,
      ...(input.kind === "EXAM" ? { examKind: input.examKind, examYear: input.examYear, period: input.period } : { courseName: data.courseName ?? null }),
      note: input.note ?? null,
    };
    await writeAudit(tx, { actorId: actor.id, action: "CREATE", entityType: "content_request", entityId: created.id, facultyId, after });
    return created;
  }, TX);
}

/** Team page "Demandes": the open ones (oldest first) and the latest handled ones. */
export async function listRequests(facultyId: string): Promise<RequestLists> {
  const [open, handled] = await Promise.all([
    prisma.contentRequest.findMany({ where: { facultyId, status: "OPEN" }, orderBy: { createdAt: "asc" }, select: REQUEST_SELECT }),
    prisma.contentRequest.findMany({
      where: { facultyId, status: { not: "OPEN" } },
      orderBy: { handledAt: "desc" },
      take: HANDLED_REQUESTS_SHOWN,
      select: REQUEST_SELECT,
    }),
  ]);
  return { open: open.map(toRequestRow), handled: handled.map(toRequestRow) };
}

/** The requester's home: their open requests and the ones handled in the last 30 days. */
export async function listMyRequests(userId: string, facultyId: string, now: Date = new Date()): Promise<RequestLists> {
  const since = new Date(now.getTime() - REQUEST_NEWS_DAYS * 24 * 60 * 60 * 1000);
  const [open, handled] = await Promise.all([
    prisma.contentRequest.findMany({ where: { facultyId, requestedById: userId, status: "OPEN" }, orderBy: { createdAt: "desc" }, select: REQUEST_SELECT }),
    prisma.contentRequest.findMany({
      where: { facultyId, requestedById: userId, status: { not: "OPEN" }, handledAt: { gte: since } },
      orderBy: { handledAt: "desc" },
      take: HANDLED_REQUESTS_SHOWN,
      select: REQUEST_SELECT,
    }),
  ]);
  return { open: open.map(toRequestRow), handled: handled.map(toRequestRow) };
}

export async function countOpenRequests(facultyId: string): Promise<number> {
  return prisma.contentRequest.count({ where: { facultyId, status: "OPEN" } });
}

/** The open request, still open (claimed by the update's `where`). */
async function claimRequest(tx: Tx, facultyId: string, id: string, data: Prisma.ContentRequestUncheckedUpdateManyInput): Promise<void> {
  const claimed = await tx.contentRequest.updateMany({ where: { id, facultyId, status: "OPEN" }, data });
  if (claimed.count !== 1) throw new AdminError(REQUEST_HANDLED);
}

async function loadOpenRequest(tx: Tx, facultyId: string, id: string) {
  const request = await tx.contentRequest.findFirst({ where: { id, facultyId }, select: REQUEST_SELECT });
  if (!request) throw new AdminError(NOT_IN_FACULTY);
  if (request.status !== "OPEN") throw new AdminError(REQUEST_HANDLED);
  return request;
}

/**
 * "Traitée": after creating the exam (its id) or by hand. Without an id, the exam with the
 * requested key (or the course with the requested name) is linked when it exists.
 */
export async function completeRequest(actorId: string, facultyId: string, id: string, resultId: string | null, now: Date = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const request = await loadOpenRequest(tx, facultyId, id);
    let result = resultId;
    if (request.kind === "EXAM") {
      if (result) await assertExamIn(tx, facultyId, result);
      else if (request.examKind && request.examYear !== null && request.period) {
        result = await findExamByKey(facultyId, { moduleId: request.moduleId, kind: request.examKind, examYear: request.examYear, period: request.period }, undefined, tx);
      }
    } else if (result) {
      const course = await tx.course.findFirst({ where: { id: result, module: { facultyYear: { facultyId } } }, select: { id: true } });
      if (!course) throw new AdminError(NOT_IN_FACULTY);
    } else {
      const courses = await tx.course.findMany({ where: { moduleId: request.moduleId }, select: { id: true, name: true } });
      result = courses.find((c) => nameKey(c.name) === nameKey(request.courseName ?? ""))?.id ?? null;
    }
    await claimRequest(tx, facultyId, id, { status: "DONE", handledById: actorId, handledAt: now, resultId: result });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "content_request", entityId: id, facultyId, before: { status: "OPEN" }, after: { status: "DONE", resultId: result, label: requestLabel(toRequestRow(request)) } });
  }, TX);
}

/** "Refuser", with an optional note the requester reads on their home. */
export async function rejectRequest(actorId: string, facultyId: string, id: string, note: string | null, now: Date = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const request = await loadOpenRequest(tx, facultyId, id);
    await claimRequest(tx, facultyId, id, { status: "REJECTED", handledById: actorId, handledAt: now, responseNote: note });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "content_request", entityId: id, facultyId, before: { status: "OPEN" }, after: { status: "REJECTED", note, label: requestLabel(toRequestRow(request)) } });
  }, TX);
}

/** "Créer le cours" of a course request (name editable), then the request is done with it. */
export async function createRequestedCourse(actorId: string, facultyId: string, id: string, name: string, now: Date = new Date()): Promise<{ courseId: string }> {
  const request = await prisma.contentRequest.findFirst({ where: { id, facultyId }, select: { kind: true, status: true, moduleId: true } });
  if (!request || request.kind !== "COURSE") throw new AdminError(NOT_IN_FACULTY);
  if (request.status !== "OPEN") throw new AdminError(REQUEST_HANDLED);
  const { ids } = await createCourses(actorId, facultyId, request.moduleId, [cleanName(name)]);
  await completeRequest(actorId, facultyId, id, ids[0], now);
  return { courseId: ids[0] };
}

// ------------------------------------------------------------
// Team page (T4)
// ------------------------------------------------------------

interface CountsRaw {
  id: string;
  thisWeek: number;
  thisMonth: number;
  drafts: number;
  sentBack: number;
  published: number;
  reviewed: number;
  accepted: number;
}

/** One row per sub admin of the faculty: weekly numbers, review outcome, reports, assignments, last activity. */
export async function getTeamPage(facultyId: string, now: Date = new Date()): Promise<TeamPage> {
  const members = await listTeamMembers(facultyId);
  const weeks = lastWeeks(now);
  if (members.length === 0) return { members: [], weeks };

  const ids = members.map((m) => m.id);
  const weekStart = algiersDayStart(weeks[weeks.length - 1]);
  const monthStart = algiersDayStart(monthStartDay(now));
  const firstWeek = algiersDayStart(weeks[0]);
  const inFaculty = Prisma.sql`
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id AND fy.faculty_id = ${facultyId}`;

  const [counts, weekly, reports, assigned, activity] = await Promise.all([
    // Reviewed = published or sent back at least once (audit rows); accepted = published, never sent back
    prisma.$queryRaw<CountsRaw[]>`
      WITH fq AS (
        SELECT q.id, q.created_by_id, q.status, q.review_note, q.created_at
        FROM questions q ${inFaculty}
        WHERE q.created_by_id = ANY(${ids}) AND q.deleted_at IS NULL
      ),
      rev AS (
        SELECT a.entity_id AS qid,
               bool_or(a.action = 'PUBLISH') AS published,
               bool_or(a.action = 'UPDATE' AND a.after->>'reviewNote' IS NOT NULL) AS sent_back
        FROM audit_logs a
        WHERE a.entity_type = 'question' AND a.entity_id IN (SELECT id FROM fq)
          AND (a.action = 'PUBLISH' OR (a.action = 'UPDATE' AND a.after->>'reviewNote' IS NOT NULL))
        GROUP BY a.entity_id
      )
      SELECT fq.created_by_id AS id,
             COUNT(*) FILTER (WHERE fq.created_at >= ${weekStart})::int AS "thisWeek",
             COUNT(*) FILTER (WHERE fq.created_at >= ${monthStart})::int AS "thisMonth",
             COUNT(*) FILTER (WHERE fq.status = 'DRAFT' AND fq.review_note IS NULL)::int AS "drafts",
             COUNT(*) FILTER (WHERE fq.status = 'DRAFT' AND fq.review_note IS NOT NULL)::int AS "sentBack",
             COUNT(*) FILTER (WHERE fq.status = 'PUBLISHED')::int AS "published",
             COUNT(rev.qid) FILTER (WHERE rev.published OR rev.sent_back)::int AS "reviewed",
             COUNT(rev.qid) FILTER (WHERE rev.published AND NOT rev.sent_back)::int AS "accepted"
      FROM fq LEFT JOIN rev ON rev.qid = fq.id
      GROUP BY fq.created_by_id`,
    // Monday-based weeks in Algiers time (date_trunc('week') starts on Monday)
    prisma.$queryRaw<{ id: string; week: string; n: number }[]>`
      SELECT q.created_by_id AS id,
             to_char(date_trunc('week', (q.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Algiers'), 'YYYY-MM-DD') AS week,
             COUNT(*)::int AS n
      FROM questions q ${inFaculty}
      WHERE q.created_by_id = ANY(${ids}) AND q.deleted_at IS NULL AND q.created_at >= ${firstWeek}
      GROUP BY 1, 2`,
    prisma.$queryRaw<{ id: string; n: number }[]>`
      SELECT q.created_by_id AS id, COUNT(*)::int AS n
      FROM question_reports r JOIN questions q ON q.id = r.question_id ${inFaculty}
      WHERE r.status = 'OPEN' AND q.deleted_at IS NULL AND q.created_by_id = ANY(${ids})
      GROUP BY 1`,
    prisma.$queryRaw<{ id: string; n: number }[]>`
      SELECT a.user_id AS id, COUNT(*)::int AS n
      FROM exam_assignments a JOIN exams e ON e.id = a.exam_id JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id AND fy.faculty_id = ${facultyId}
      WHERE a.done_at IS NULL AND a.user_id = ANY(${ids})
      GROUP BY 1`,
    prisma.$queryRaw<{ id: string; at: Date }[]>`
      SELECT actor_id AS id, MAX(created_at) AS at
      FROM audit_logs
      WHERE faculty_id = ${facultyId} AND actor_id = ANY(${ids})
      GROUP BY 1`,
  ]);

  const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
  const countMap = byId(counts);
  const reportMap = byId(reports);
  const assignedMap = byId(assigned);
  const activityMap = byId(activity);

  const stats: TeamMemberStats[] = members.map((m) => {
    const c = countMap.get(m.id);
    return {
      ...m,
      assignedOpen: assignedMap.get(m.id)?.n ?? 0,
      thisWeek: c?.thisWeek ?? 0,
      thisMonth: c?.thisMonth ?? 0,
      drafts: c?.drafts ?? 0,
      sentBack: c?.sentBack ?? 0,
      published: c?.published ?? 0,
      reviewed: c?.reviewed ?? 0,
      accepted: c?.accepted ?? 0,
      openReports: reportMap.get(m.id)?.n ?? 0,
      lastActivity: activityMap.get(m.id)?.at.toISOString() ?? null,
      weekly: fillWeeks(
        weeks,
        weekly.filter((w) => w.id === m.id),
      ),
    };
  });
  return { members: stats, weeks };
}
