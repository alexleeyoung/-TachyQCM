import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { algiersDayStart } from "@/lib/admin/question-bank";
import { fillWeeks, lastWeeks, monthStartDay } from "@/lib/admin/team";
import type { Role } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { writeAudit, writeAudits } from "@/server/audit";
import { assertExamIn, NOT_IN_FACULTY } from "@/server/admin/scope";
import type { TeamMemberRef, TeamMemberStats, TeamPage } from "@/types/admin-team";

type Tx = Prisma.TransactionClient;

interface Actor {
  id: string;
  role: Role;
}

const TX = { timeout: 15_000 };

export const NOT_IN_TEAM = "Ce sous-admin ne fait pas partie de l'équipe de cette faculté.";
export const NOT_YOUR_ASSIGNMENT = "Cet examen ne t'est pas attribué.";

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
// Team page (T4)
// ------------------------------------------------------------

interface CountsRaw {
  id: string;
  thisWeek: number;
  thisMonth: number;
  published: number;
}

/** One row per sub admin of the faculty: weekly numbers, live questions, reports, assignments, last activity. */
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
    prisma.$queryRaw<CountsRaw[]>`
      SELECT q.created_by_id AS id,
             COUNT(*) FILTER (WHERE q.created_at >= ${weekStart})::int AS "thisWeek",
             COUNT(*) FILTER (WHERE q.created_at >= ${monthStart})::int AS "thisMonth",
             COUNT(*)::int AS "published"
      FROM questions q ${inFaculty}
      WHERE q.created_by_id = ANY(${ids}) AND q.deleted_at IS NULL
      GROUP BY q.created_by_id`,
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
      published: c?.published ?? 0,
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
