import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { batchPath } from "@/lib/admin/codes";
import { algiersDayEnd, algiersDayStart, likeContains } from "@/lib/admin/question-bank";
import { pageWindow } from "@/lib/admin/table-url";
import {
  INACTIVE_DAYS,
  afterTrialIds,
  deletionProblem,
  periodStatus,
  planEnd,
  roleChangeProblem,
  staffRemovalProblem,
  statusFromFlags,
  subscriptionNotes,
  trialChipLabel,
  trialEndProblem,
  type AssignableRole,
  type SubscriptionAuditRow,
  type UserSort,
  type UsersState,
} from "@/lib/admin/users";
import type { Role } from "@/lib/auth/roles";
import { levelShort } from "@/lib/faculty/labels";
import { visitsOpenedBy } from "@/lib/faculty/visits";
import { formatShortDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { computeStreakFromDays } from "@/lib/streak";
import type { GrantLength } from "@/lib/subscriptions/renewal";
import { requestPasswordReset, resendEmailVerification, type ResendResult } from "@/server/account";
import { assignStaff, unassignStaff } from "@/server/admin/faculties";
import { CHANGED_MEANWHILE } from "@/server/admin/structure";
import { writeAudit } from "@/server/audit";
import { notifyActivation } from "@/server/subscription-notifications";
import { GrantEndTooEarlyError, grantYear, lockGrant } from "@/server/subscriptions";
import type {
  DeletionCounts,
  PeriodOrigin,
  SubscriptionGroup,
  UserDetail,
  UserListResult,
  UserListRow,
  UserStatus,
  UserYearChip,
  UsersSummary,
} from "@/types/admin-users";

type Tx = Prisma.TransactionClient;

/** Interactive transactions here: the default 5 s is too short on a slow network. */
const TX = { timeout: 15_000 };

const DAY_MS = 24 * 60 * 60 * 1000;
const STREAK_WINDOW_DAYS = 365;
const NOT_FOUND = "Ce compte n'existe plus. Recharge la page.";

const LEVEL = { select: { name: true, slug: true, sortOrder: true, unlocksAllYears: true } } as const;
const FACULTY = { select: { id: true, name: true, slug: true, color: true, isActive: true, sortOrder: true } } as const;

const yearLabel = (fy: { studyYear: { slug: string; name: string }; faculty: { name: string } }) =>
  `${levelShort(fy.studyYear)} · ${fy.faculty.name}`;

// ------------------------------------------------------------
// List
// ------------------------------------------------------------

interface UserSqlRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  verified: boolean;
  created_at: Date;
  last_activity: Date | null;
  connected: boolean;
  subscribed: boolean;
  ever: boolean;
  trial_running: boolean;
  trial_used: boolean;
  total: number;
}

/** SQL of each list status, on the flags of the `b` CTE (same order as `statusFromFlags`). */
const STATUS_SQL: Record<UserStatus, Prisma.Sql> = {
  subscribed: Prisma.sql`b.subscribed`,
  trial: Prisma.sql`(NOT b.subscribed AND b.trial_running)`,
  expired: Prisma.sql`(NOT b.subscribed AND NOT b.trial_running AND b.ever)`,
  trialEnded: Prisma.sql`(NOT b.ever AND NOT b.trial_running AND b.trial_used)`,
  never: Prisma.sql`(NOT b.ever AND NOT b.trial_used)`,
};

const USER_ORDER: Record<UserSort, Prisma.Sql> = {
  recent: Prisma.sql`b.created_at DESC, b.id`,
  activity: Prisma.sql`b.last_activity DESC NULLS LAST, b.created_at DESC, b.id`,
  name: Prisma.sql`unaccent(lower(coalesce(b.name, b.email))), b.id`,
};

function usersWhere(state: UsersState, now: Date): Prisma.Sql {
  const where: Prisma.Sql[] = [Prisma.sql`TRUE`];
  const { role, faculty, level, status, verified, activity } = state.filters;
  if (role.length > 0) where.push(Prisma.sql`b.role IN (${Prisma.join(role)})`);
  if (status.length > 0) {
    // The URL values were checked against USER_STATUSES by `tableStateFromParams`
    const parts = status.map((s) => STATUS_SQL[s as UserStatus]);
    where.push(Prisma.sql`(${Prisma.join(parts, " OR ")})`);
  }
  if (verified.length === 1) where.push(verified[0] === "yes" ? Prisma.sql`b.verified` : Prisma.sql`NOT b.verified`);
  if (activity.includes("inactive")) {
    where.push(Prisma.sql`COALESCE(b.last_activity, b.created_at) < ${new Date(now.getTime() - INACTIVE_DAYS * DAY_MS)}`);
  }
  // A running subscription of that level (in those faculties); faculties alone also match their sub admins
  const running = Prisma.sql`s.user_id = b.id AND s.starts_at <= ${now} AND s.expires_at > ${now}`;
  if (level.length > 0) {
    const inFaculty = faculty.length > 0 ? Prisma.sql`AND fy.faculty_id IN (${Prisma.join(faculty)})` : Prisma.empty;
    where.push(Prisma.sql`EXISTS (SELECT 1 FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
      WHERE ${running} AND fy.study_year_id IN (${Prisma.join(level)}) ${inFaculty})`);
  } else if (faculty.length > 0) {
    where.push(Prisma.sql`(EXISTS (SELECT 1 FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
        WHERE ${running} AND fy.faculty_id IN (${Prisma.join(faculty)}))
      OR EXISTS (SELECT 1 FROM staff_faculties sf WHERE sf.user_id = b.id AND sf.faculty_id IN (${Prisma.join(faculty)})))`);
  }
  if (state.from) where.push(Prisma.sql`b.created_at >= ${algiersDayStart(state.from)}`);
  if (state.to) where.push(Prisma.sql`b.created_at < ${algiersDayEnd(state.to)}`);
  // Every word in the name or the email, accents and case ignored
  for (const term of state.q.split(/\s+/).filter(Boolean)) {
    where.push(Prisma.sql`unaccent(lower(coalesce(b.name, '') || ' ' || b.email)) LIKE unaccent(lower(${likeContains(term)}))`);
  }
  return Prisma.join(where, " AND ");
}

/** Per user: flags and last activity (latest session write or login), filtered and paged in SQL. */
async function readUsersPage(state: UsersState, now: Date, skip: number): Promise<UserSqlRow[]> {
  return prisma.$queryRaw<UserSqlRow[]>`
    WITH b AS (
      SELECT u.id, u.name, u.email, u.image, u.role::text AS role, u.email_verified IS NOT NULL AS verified,
             u.created_at, u.active_session_id IS NOT NULL AS connected,
             GREATEST(u.active_session_at, act.last_session) AS last_activity,
             EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL') AS subscribed,
             EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.source <> 'TRIAL') AS ever,
             EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source = 'TRIAL') AS trial_running,
             EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.source = 'TRIAL') AS trial_used
      FROM users u
      LEFT JOIN LATERAL (SELECT max(ss.updated_at) AS last_session FROM study_sessions ss WHERE ss.user_id = u.id) act ON TRUE
    )
    SELECT b.*, COUNT(*) OVER ()::int AS total
    FROM b
    WHERE ${usersWhere(state, now)}
    ORDER BY ${USER_ORDER[state.sort]}
    LIMIT ${state.size} OFFSET ${skip}`;
}

/** One page of users with their running years ("3A · Oran") and, for sub admins, their faculties. */
export async function listUsersAdmin(state: UsersState, now: Date = new Date()): Promise<UserListResult> {
  const [firstTry, faculties, levels] = await Promise.all([
    readUsersPage(state, now, (state.page - 1) * state.size),
    prisma.faculty.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, isActive: true } }),
    prisma.studyYear.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true } }),
  ]);
  let rows = firstTry;
  let total = rows[0]?.total ?? 0;
  if (rows.length === 0 && state.page > 1) {
    // Past the last page (filters narrowed the list): read page 1 to learn the total, then the last page
    const head = await readUsersPage({ ...state, page: 1 }, now, 0);
    total = head[0]?.total ?? 0;
    if (total > 0) rows = await readUsersPage(state, now, pageWindow(total, state.page, state.size).skip);
  }

  const ids = rows.map((r) => r.id);
  const [subs, staff] = ids.length
    ? await Promise.all([
        prisma.subscription.findMany({
          where: { userId: { in: ids }, startsAt: { lte: now }, expiresAt: { gt: now } },
          select: {
            userId: true,
            facultyYearId: true,
            source: true,
            expiresAt: true,
            facultyYear: { select: { faculty: { select: { name: true, color: true, sortOrder: true } }, studyYear: LEVEL } },
          },
        }),
        prisma.staffFaculty.findMany({
          where: { userId: { in: ids } },
          orderBy: { faculty: { sortOrder: "asc" } },
          select: { userId: true, faculty: { select: { name: true } } },
        }),
      ])
    : [[], []];

  type Chip = UserYearChip & { order: [number, number] };
  const chips = new Map<string, Map<string, Chip>>();
  for (const s of subs) {
    const mine = chips.get(s.userId) ?? new Map<string, Chip>();
    const trial = s.source === "TRIAL";
    // A paid period of the same year wins over the trial chip
    if (trial && mine.has(s.facultyYearId)) continue;
    mine.set(s.facultyYearId, {
      label: trial ? trialChipLabel(yearLabel(s.facultyYear)) : yearLabel(s.facultyYear),
      facultyColor: s.facultyYear.faculty.color,
      trialEndsAt: trial ? s.expiresAt.toISOString() : null,
      order: [s.facultyYear.faculty.sortOrder, s.facultyYear.studyYear.sortOrder],
    });
    chips.set(s.userId, mine);
  }

  return {
    rows: rows.map(
      (r): UserListRow => ({
        id: r.id,
        name: r.name,
        email: r.email,
        image: r.image,
        role: r.role,
        emailVerified: r.verified,
        createdAt: r.created_at.toISOString(),
        lastActivityAt: r.last_activity?.toISOString() ?? null,
        connected: r.connected,
        status: statusFromFlags({ subscribed: r.subscribed, ever: r.ever, trialRunning: r.trial_running, trialUsed: r.trial_used }),
        years: [...(chips.get(r.id)?.values() ?? [])]
          .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
          .map(({ label, facultyColor, trialEndsAt }) => ({ label, facultyColor, trialEndsAt })),
        staffFaculties: staff.filter((s) => s.userId === r.id).map((s) => s.faculty.name),
      }),
    ),
    total,
    window: pageWindow(total, state.page, state.size),
    faculties: faculties.map((f) => ({ id: f.id, label: f.isActive ? f.name : `${f.name} (masquée)` })),
    levels: levels.map((l) => ({ id: l.id, label: levelShort(l) })),
  };
}

/** "4 812 utilisateurs · 1 290 abonnés actifs · 37 en essai" (every faculty, not the filters). */
export async function getUsersSummary(now: Date = new Date()): Promise<UsersSummary> {
  const [users, [counts]] = await Promise.all([
    prisma.user.count(),
    // Per user with a running period: paid one, or only a trial (T9: trials are never subscribers)
    prisma.$queryRaw<{ subscribers: number; trials: number }[]>`
      SELECT COUNT(*) FILTER (WHERE paid)::int AS subscribers, COUNT(*) FILTER (WHERE NOT paid)::int AS trials
      FROM (SELECT user_id, bool_or(source <> 'TRIAL') AS paid FROM subscriptions
            WHERE starts_at <= ${now} AND expires_at > ${now} GROUP BY user_id) r`,
  ]);
  return { users, subscribers: counts?.subscribers ?? 0, trials: counts?.trials ?? 0 };
}

// ------------------------------------------------------------
// User page
// ------------------------------------------------------------

async function countAdmins(db: Tx | typeof prisma): Promise<number> {
  return db.user.count({ where: { role: "ADMIN" } });
}

/** Everything the user page shows, in a fixed number of queries. Null when the account doesn't exist. */
export async function getUserDetail(actorId: string, userId: string, now: Date = new Date()): Promise<UserDetail | null> {
  const [user, subs, audits, activity, stats, answerDays, proofs, codes, payments, faculties, adminCount, answers] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        emailVerified: true,
        passwordHash: true,
        createdAt: true,
        activeSessionId: true,
        activeSessionAt: true,
        activeSessionLabel: true,
        lastFaculty: { select: { name: true, slug: true } },
        staffFaculties: { orderBy: { faculty: { sortOrder: "asc" } }, select: { faculty: { select: { id: true, name: true, color: true } } } },
        _count: {
          select: {
            studySessions: true,
            favorites: true,
            notes: true,
            subscriptions: true,
            reports: true,
            payments: true,
            paymentProofs: true,
            codesUsed: true,
            questionsCreated: true,
          },
        },
      },
    }),
    prisma.subscription.findMany({
      where: { userId },
      orderBy: { startsAt: "desc" },
      select: {
        id: true,
        facultyYearId: true,
        source: true,
        startsAt: true,
        expiresAt: true,
        paymentProofId: true,
        approvalCode: { select: { code: true, batchLabel: true } },
        grantedBy: { select: { name: true, email: true } },
        facultyYear: { select: { isActive: true, studyYearId: true, faculty: FACULTY, studyYear: LEVEL } },
      },
    }),
    prisma.$queryRaw<(SubscriptionAuditRow & { actorName: string | null })[]>`
      SELECT a.entity_id AS "entityId", a.action::text AS "action", a.actor_id AS "actorId", a.created_at AS "createdAt",
             a.after, coalesce(u.name, u.email) AS "actorName"
      FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.entity_type = 'subscription' AND a.entity_id IN (SELECT id FROM subscriptions WHERE user_id = ${userId})`,
    prisma.$queryRaw<{ facultyId: string; sessions: number; lastSession: Date | null }[]>`
      SELECT fy.faculty_id AS "facultyId", COUNT(*)::int AS "sessions", MAX(s.updated_at) AS "lastSession"
      FROM study_sessions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
      WHERE s.user_id = ${userId} GROUP BY fy.faculty_id`,
    // Same counters as the dashboard (every answer once, cached per course)
    prisma.$queryRaw<{ facultyId: string; answered: number; correct: number }[]>`
      SELECT fy.faculty_id AS "facultyId", SUM(st.answered_count)::int AS "answered", SUM(st.correct_count)::int AS "correct"
      FROM user_course_stats st JOIN courses c ON c.id = st.course_id JOIN modules m ON m.id = c.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      WHERE st.user_id = ${userId} GROUP BY fy.faculty_id`,
    prisma.$queryRaw<{ day: string }[]>`
      SELECT DISTINCT to_char(sq.answered_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Algiers', 'YYYY-MM-DD') AS "day"
      FROM session_questions sq JOIN study_sessions s ON s.id = sq.session_id
      WHERE s.user_id = ${userId} AND sq.answered_at >= ${new Date(now.getTime() - STREAK_WINDOW_DAYS * DAY_MS)}`,
    prisma.paymentProof.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, amountDzd: true, status: true, createdAt: true, facultyYear: { select: { faculty: FACULTY, studyYear: LEVEL } } },
    }),
    prisma.approvalCode.findMany({
      where: { usedById: userId },
      orderBy: { usedAt: "desc" },
      select: { code: true, batchLabel: true, usedAt: true, facultyYear: { select: { faculty: FACULTY, studyYear: LEVEL } } },
    }),
    prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, amountDzd: true, status: true, createdAt: true, facultyYear: { select: { faculty: FACULTY, studyYear: LEVEL } } },
    }),
    prisma.faculty.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        isActive: true,
        years: { orderBy: { studyYear: { sortOrder: "asc" } }, select: { id: true, isActive: true, studyYearId: true, studyYear: LEVEL } },
      },
    }),
    countAdmins(prisma),
    prisma.sessionQuestion.count({ where: { session: { userId }, answeredAt: { not: null } } }),
  ]);
  if (!user) return null;

  const notes = subscriptionNotes(audits);
  const actorNames = new Map(audits.map((a) => [a.actorId, a.actorName]));
  const byId = new Map(subs.map((s) => [s.id, s]));

  const origin = (s: (typeof subs)[number]): PeriodOrigin => {
    const f = s.facultyYear.faculty;
    switch (s.source) {
      case "CODE":
        return {
          kind: "code",
          code: s.approvalCode?.code ?? "",
          batchLabel: s.approvalCode?.batchLabel ?? null,
          batchHref: batchPath(f.slug, s.approvalCode?.batchLabel ?? null),
        };
      case "RECEIPT":
        return { kind: "receipt", proofId: s.paymentProofId ?? "" };
      case "PAYMENT":
        return { kind: "payment" };
      case "TRIAL":
        return { kind: "trial" };
      case "ADMIN_GRANT": {
        const by = s.grantedBy ? (s.grantedBy.name ?? s.grantedBy.email) : null;
        const fromId = notes.transferredFrom.get(s.id);
        if (fromId) {
          const from = byId.get(fromId);
          return { kind: "transfer", by, from: from ? yearLabel(from.facultyYear) : null };
        }
        return { kind: "grant", by, reason: notes.grantReason.get(s.id) ?? null };
      }
    }
  };

  // Same-level visits (cross-faculty part 3): every faculty with its years, for `visitsOpenedBy`
  const visitFaculties = faculties.map((f) => ({
    id: f.id,
    name: f.name,
    isActive: f.isActive,
    years: f.years.map((y) => ({
      id: y.id,
      facultyId: f.id,
      studyYearId: y.studyYearId,
      isActive: y.isActive,
      unlocksAllYears: y.studyYear.unlocksAllYears,
      slug: y.studyYear.slug,
      name: y.studyYear.name,
    })),
  }));

  const afterTrial = afterTrialIds(subs.map((s) => ({ ...s, trial: s.source === "TRIAL" })));
  const trialUsedAt = subs.find((s) => s.source === "TRIAL")?.startsAt ?? null;

  const groups = new Map<string, SubscriptionGroup>();
  for (const s of subs) {
    const f = s.facultyYear.faculty;
    const group = groups.get(f.id) ?? { facultyId: f.id, name: f.name, color: f.color, hidden: !f.isActive, periods: [] };
    const ended = notes.ended.get(s.id);
    const status = periodStatus(s, now);
    const subscribed = {
      id: s.facultyYearId,
      facultyId: f.id,
      studyYearId: s.facultyYear.studyYearId,
      isActive: s.facultyYear.isActive,
      unlocksAllYears: s.facultyYear.studyYear.unlocksAllYears,
    };
    group.periods.push({
      opensAlso: status === "active" ? visitsOpenedBy(subscribed, visitFaculties) : [],
      id: s.id,
      label: yearLabel(s.facultyYear),
      status,
      startsAt: s.startsAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      origin: origin(s),
      afterTrial: afterTrial.has(s.id),
      ended: ended ? { reason: ended.reason, by: actorNames.get(ended.actorId) ?? null, at: ended.at.toISOString() } : null,
    });
    groups.set(f.id, group);
  }

  // Faculties in the picker order (the faculty list is already sorted)
  const facultyOrder = (id: string) => {
    const i = faculties.findIndex((f) => f.id === id);
    return i === -1 ? faculties.length : i;
  };
  const statsById = new Map(stats.map((s) => [s.facultyId, s]));
  const byFaculty = [...new Set([...activity.map((a) => a.facultyId), ...stats.map((s) => s.facultyId)])]
    .sort((a, b) => facultyOrder(a) - facultyOrder(b))
    .map((facultyId) => {
      const f = faculties[facultyOrder(facultyId)];
      return {
        facultyId,
        name: f?.name ?? "—",
        color: subs.find((s) => s.facultyYear.faculty.id === facultyId)?.facultyYear.faculty.color ?? "slate",
        answered: statsById.get(facultyId)?.answered ?? 0,
        correct: statsById.get(facultyId)?.correct ?? 0,
        sessions: activity.find((x) => x.facultyId === facultyId)?.sessions ?? 0,
      };
    });
  const lastSession = activity.reduce<Date | null>((max, a) => (a.lastSession && (!max || a.lastSession > max) ? a.lastSession : max), null);
  const lastActivity = [lastSession, user.activeSessionAt].filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

  const coverage = new Map<string, Date>();
  for (const s of subs) {
    if (s.expiresAt > now && (!coverage.has(s.facultyYearId) || s.expiresAt > coverage.get(s.facultyYearId)!)) coverage.set(s.facultyYearId, s.expiresAt);
  }

  const counts: DeletionCounts = {
    sessions: user._count.studySessions,
    answers,
    favorites: user._count.favorites,
    notes: user._count.notes,
    subscriptions: user._count.subscriptions,
    reports: user._count.reports,
    payments: user._count.payments,
    receipts: user._count.paymentProofs,
    codes: user._count.codesUsed,
    questions: user._count.questionsCreated,
  };

  const running = subs.filter((s) => s.expiresAt > now).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role: user.role,
    emailVerifiedAt: user.emailVerified?.toISOString() ?? null,
    hasPassword: user.passwordHash !== null,
    createdAt: user.createdAt.toISOString(),
    trialUsedAt: trialUsedAt?.toISOString() ?? null,
    lastFaculty: user.lastFaculty,
    activeSession: user.activeSessionId
      ? { label: user.activeSessionLabel, since: user.activeSessionAt?.toISOString() ?? null }
      : null,
    staffFaculties: user.staffFaculties.map((s) => s.faculty),
    subscriptions: [...groups.values()].sort((a, b) => facultyOrder(a.facultyId) - facultyOrder(b.facultyId)),
    activity: {
      total: {
        answered: byFaculty.reduce((s, f) => s + f.answered, 0),
        correct: byFaculty.reduce((s, f) => s + f.correct, 0),
        sessions: byFaculty.reduce((s, f) => s + f.sessions, 0),
      },
      byFaculty,
      streakDays: computeStreakFromDays(
        answerDays.map((d) => d.day),
        now,
      ),
      lastActivityAt: lastActivity?.toISOString() ?? null,
    },
    proofs: proofs.map((p) => ({ id: p.id, label: yearLabel(p.facultyYear), amountDzd: p.amountDzd, status: p.status, createdAt: p.createdAt.toISOString() })),
    codes: codes.map((c) => ({
      code: c.code,
      label: yearLabel(c.facultyYear),
      batchLabel: c.batchLabel,
      batchHref: batchPath(c.facultyYear.faculty.slug, c.batchLabel),
      usedAt: (c.usedAt ?? now).toISOString(),
    })),
    payments: payments.map((p) => ({ id: p.id, label: yearLabel(p.facultyYear), amountDzd: p.amountDzd, status: p.status, createdAt: p.createdAt.toISOString() })),
    counts,
    isSelf: user.id === actorId,
    isLastAdmin: user.role === "ADMIN" && adminCount <= 1,
    allFaculties: faculties.map((f) => ({ id: f.id, name: f.name, hidden: !f.isActive })),
    grantFaculties: faculties
      .filter((f) => f.years.length > 0)
      .map((f) => ({
        id: f.id,
        name: f.name,
        hidden: !f.isActive,
        years: f.years.map((y) => ({
          id: y.id,
          label: levelShort(y.studyYear),
          hidden: !y.isActive,
          unlocksAllYears: y.studyYear.unlocksAllYears,
          coverageEnd: coverage.get(y.id)?.toISOString() ?? null,
        })),
      })),
    transfer: {
      faculties: faculties.map((f) => ({ id: f.id, name: f.name })),
      student: {
        id: user.id,
        email: user.email,
        name: user.name,
        // A trial can't be transferred (free-trial part 1): not offered in the dialog
        subscriptions: running.filter((s) => s.source !== "TRIAL").map((s) => ({
          id: s.id,
          label: yearLabel(s.facultyYear),
          facultyId: s.facultyYear.faculty.id,
          startsAt: s.startsAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          upcoming: s.startsAt > now,
        })),
      },
    },
  };
}

// ------------------------------------------------------------
// Subscriptions: offer, end
// ------------------------------------------------------------

export interface GrantInput {
  userId: string;
  facultyYearId: string;
  length: GrantLength;
  reason: string;
}

/**
 * "Offrir une année" (ADMIN_GRANT) through `grantYear`: an active faculty year is extended from
 * its current expiry, so no day is lost. A hidden faculty year is allowed (support before launch).
 * Audited with the reason, in the same transaction.
 */
export async function grantSubscription(
  actorId: string,
  input: GrantInput,
  now: Date = new Date(),
): Promise<{ label: string; startsAt: string; expiresAt: string }> {
  return prisma.$transaction(async (tx) => {
    const [user, year] = await Promise.all([
      tx.user.findUnique({ where: { id: input.userId }, select: { id: true } }),
      tx.facultyYear.findUnique({
        where: { id: input.facultyYearId },
        select: { id: true, facultyId: true, faculty: { select: { name: true } }, studyYear: { select: { name: true, slug: true } } },
      }),
    ]);
    if (!user) throw new AdminError(NOT_FOUND);
    if (!year) throw new AdminError("Ce niveau n'existe plus dans cette faculté. Recharge la page.");

    let window: { id: string; startsAt: Date; expiresAt: Date };
    try {
      window = await grantYear(tx, user.id, year.id, { source: "ADMIN_GRANT", grantedById: actorId }, now, input.length);
    } catch (error) {
      if (error instanceof GrantEndTooEarlyError) {
        throw new AdminError(`Ce niveau est déjà couvert jusqu'au ${formatShortDate(error.startsAt.toISOString())} : choisis un dernier jour après.`);
      }
      throw error;
    }
    await notifyActivation(tx, { subscriptionId: window.id, kind: "SUBSCRIPTION_GIFTED", actorId, now });
    await writeAudit(tx, {
      actorId,
      action: "CREATE",
      entityType: "subscription",
      entityId: window.id,
      facultyId: year.facultyId,
      after: {
        userId: user.id,
        facultyYearId: year.id,
        source: "ADMIN_GRANT",
        length: input.length.kind,
        startsAt: window.startsAt.toISOString(),
        expiresAt: window.expiresAt.toISOString(),
        reason: input.reason,
      },
    });
    return { label: yearLabel(year), startsAt: window.startsAt.toISOString(), expiresAt: window.expiresAt.toISOString() };
  }, TX);
}

export interface EndInput {
  subscriptionId: string;
  /** "now", or the instant the new last day ends. */
  endAt: "now" | Date;
  reason: string;
  expectedExpiresAt: string;
}

/**
 * "Terminer" / "Raccourcir": only `expiresAt` moves (a period that hasn't started and ends now
 * becomes a 1-second period ending now). The row is never deleted: it may point to a payment,
 * a receipt or a code. Access stops at once (sessions of that year lock).
 */
export async function endSubscription(actorId: string, input: EndInput, now: Date = new Date()): Promise<{ label: string; expiresAt: string }> {
  return prisma.$transaction(async (tx) => {
    const read = () =>
      tx.subscription.findUnique({
        where: { id: input.subscriptionId },
        select: {
          id: true,
          userId: true,
          facultyYearId: true,
          source: true,
          startsAt: true,
          expiresAt: true,
          facultyYear: { select: { facultyId: true, faculty: { select: { name: true } }, studyYear: { select: { name: true, slug: true } } } },
        },
      });
    const first = await read();
    if (!first) throw new AdminError("Cette période n'existe plus. Recharge la page.");
    await lockGrant(tx, first.userId, first.facultyYearId);
    const sub = await read();
    if (!sub || sub.expiresAt.toISOString() !== input.expectedExpiresAt) throw new AdminError(CHANGED_MEANWHILE);
    const trial = sub.source === "TRIAL";
    const trialProblem = trialEndProblem(trial, input.endAt);
    if (trialProblem) throw new AdminError(trialProblem);

    const plan = planEnd(sub, input.endAt === "now" ? now : input.endAt, now);
    if (!plan.ok) throw new AdminError(plan.error);
    const updated = await tx.subscription.updateMany({
      where: { id: sub.id, expiresAt: sub.expiresAt },
      data: { startsAt: plan.startsAt, expiresAt: plan.expiresAt },
    });
    if (updated.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType: "subscription",
      entityId: sub.id,
      facultyId: sub.facultyYear.facultyId,
      before: { startsAt: sub.startsAt.toISOString(), expiresAt: sub.expiresAt.toISOString() },
      after: {
        startsAt: plan.startsAt.toISOString(),
        expiresAt: plan.expiresAt.toISOString(),
        ended: true,
        reason: input.reason,
        ...(trial ? { source: "TRIAL" } : {}),
      },
    });
    return { label: yearLabel(sub.facultyYear), expiresAt: plan.expiresAt.toISOString() };
  }, TX);
}

// ------------------------------------------------------------
// Active session (one device at a time)
// ------------------------------------------------------------

/** "Déconnecter": frees the account; the device is logged out at its next check (within 60 s). */
export async function clearActiveSession(actorId: string, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { activeSessionId: true, activeSessionLabel: true, activeSessionAt: true } });
    if (!user) throw new AdminError(NOT_FOUND);
    const cleared = await tx.user.updateMany({
      where: { id: userId, activeSessionId: { not: null } },
      data: { activeSessionId: null, activeSessionAt: null, activeSessionLabel: null },
    });
    if (cleared.count === 0) throw new AdminError("Aucune session active : le compte est déjà libre.");
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType: "user",
      entityId: userId,
      before: { activeSession: { label: user.activeSessionLabel, since: user.activeSessionAt?.toISOString() ?? null } },
      after: { activeSession: null },
    });
  }, TX);
}

// ------------------------------------------------------------
// Roles and sub admin faculties
// ------------------------------------------------------------

/** Locks every admin row: two admins demoting each other at once can't leave zero admins. */
async function lockAdmins(tx: Tx): Promise<number> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users WHERE role::text = 'ADMIN' FOR UPDATE`;
  return rows.length;
}

export interface RoleInput {
  userId: string;
  role: AssignableRole;
  expectedRole: Role;
  facultyIds: string[];
}

/**
 * Étudiant ↔ Sous-admin (an admin can also be demoted, never the last one, never oneself).
 * Becoming sub admin sets their faculties in the same transaction; becoming student removes
 * them (their questions stay theirs). A promoted student is logged out of their device, so their
 * next login carries the new role. Audited with role and faculties before / after.
 */
export async function setRole(actorId: string, input: RoleInput): Promise<{ role: AssignableRole }> {
  const facultyIds = [...new Set(input.facultyIds)];
  return prisma.$transaction(async (tx) => {
    const adminCount = await lockAdmins(tx);
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, role: true, staffFaculties: { select: { facultyId: true } } },
    });
    if (!target) throw new AdminError(NOT_FOUND);
    if (target.role !== input.expectedRole) throw new AdminError(CHANGED_MEANWHILE);
    const wanted = input.role === "SUB_ADMIN" ? facultyIds : [];
    const problem = roleChangeProblem({ actorId, target, role: input.role, adminCount, facultyCount: wanted.length });
    if (problem) throw new AdminError(problem);
    if (wanted.length > 0 && (await tx.faculty.count({ where: { id: { in: wanted } } })) !== wanted.length) {
      throw new AdminError("Une des facultés n'existe plus. Recharge la page.");
    }

    await tx.user.update({
      where: { id: target.id },
      data: {
        role: input.role,
        // A student's device holds the account with a student token: free it so the next login is staff
        ...(target.role === "USER" ? { activeSessionId: null, activeSessionAt: null, activeSessionLabel: null } : {}),
      },
      select: { id: true },
    });
    await tx.staffFaculty.deleteMany({ where: { userId: target.id, facultyId: { notIn: wanted } } });
    // Exams still being typed in the faculties they leave go back to "Non attribué"
    await tx.examAssignment.deleteMany({
      where: { userId: target.id, doneAt: null, exam: { module: { facultyYear: { facultyId: { notIn: wanted } } } } },
    });
    if (wanted.length > 0) {
      await tx.staffFaculty.createMany({ data: wanted.map((facultyId) => ({ userId: target.id, facultyId })), skipDuplicates: true });
    }
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType: "user",
      entityId: target.id,
      before: { role: target.role, facultyIds: target.staffFaculties.map((s) => s.facultyId) },
      after: { role: input.role, facultyIds: wanted },
    });
    return { role: input.role };
  }, TX);
}

/** Adds a faculty to a sub admin (same service as the faculty page's "Équipe"). */
export async function addStaffFaculty(actorId: string, userId: string, facultyId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw new AdminError(NOT_FOUND);
  await assignStaff(actorId, facultyId, user.email);
}

/** Removes a faculty from a sub admin, never their last one (E3: change the role instead). */
export async function removeStaffFaculty(actorId: string, userId: string, facultyId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, _count: { select: { staffFaculties: true } } } });
  if (!user) throw new AdminError(NOT_FOUND);
  const problem = staffRemovalProblem(user.role, user._count.staffFaculties);
  if (problem) throw new AdminError(problem);
  await unassignStaff(actorId, facultyId, userId);
}

// ------------------------------------------------------------
// Delete
// ------------------------------------------------------------

/**
 * Deletes the account with the schema's rules: sessions, answers, favorites, notes, reports and
 * subscriptions go (Cascade); payments, receipts, used codes (`usedAt` stays), questions they
 * wrote and audit rows stay (SetNull). The audit row keeps the email and the counts only.
 */
export async function deleteUser(actorId: string, userId: string, typedEmail: string): Promise<{ email: string }> {
  return prisma.$transaction(async (tx) => {
    const adminCount = await lockAdmins(tx);
    const target = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        _count: {
          select: {
            studySessions: true,
            favorites: true,
            notes: true,
            subscriptions: true,
            reports: true,
            payments: true,
            paymentProofs: true,
            codesUsed: true,
            questionsCreated: true,
          },
        },
      },
    });
    if (!target) throw new AdminError(NOT_FOUND);
    if (typedEmail.trim().toLowerCase() !== target.email.toLowerCase()) throw new AdminError("L'email tapé ne correspond pas à ce compte.");
    const problem = deletionProblem({ actorId, target, adminCount });
    if (problem) throw new AdminError(problem);

    const answers = await tx.sessionQuestion.count({ where: { session: { userId }, answeredAt: { not: null } } });
    const c = target._count;
    const counts: DeletionCounts = {
      sessions: c.studySessions,
      answers,
      favorites: c.favorites,
      notes: c.notes,
      subscriptions: c.subscriptions,
      reports: c.reports,
      payments: c.payments,
      receipts: c.paymentProofs,
      codes: c.codesUsed,
      questions: c.questionsCreated,
    };
    // Verification tokens are keyed by email (no foreign key)
    await tx.verificationToken.deleteMany({ where: { identifier: target.email } });
    await tx.user.delete({ where: { id: target.id }, select: { id: true } });
    await writeAudit(tx, {
      actorId,
      action: "DELETE",
      entityType: "user",
      entityId: target.id,
      before: { email: target.email, role: target.role, counts: { ...counts } },
    });
    return { email: target.email };
  }, TX);
}

// ------------------------------------------------------------
// Emails
// ------------------------------------------------------------

async function emailOf(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw new AdminError(NOT_FOUND);
  return user.email;
}

/** "Envoyer un lien de réinitialisation": the student's usual reset email (Google-only accounts get theirs). */
export async function sendResetLink(userId: string): Promise<{ email: string }> {
  const email = await emailOf(userId);
  await requestPasswordReset(email);
  return { email };
}

/** "Renvoyer l'email de vérification" (at most once a minute, like the banner). */
export async function resendVerification(userId: string): Promise<ResendResult> {
  await emailOf(userId);
  return resendEmailVerification(userId);
}
