import "server-only";

// Free trial (free-trial part 1). No Next import, so the check scripts load it.

import { Prisma } from "@/generated/prisma/client";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { trialDays, trialState, trialWindow, type TrialRefusal, type TrialState } from "@/lib/subscriptions/trial";
import { writeAudit } from "@/server/audit";
import { grantYear } from "@/server/subscriptions";
import type { TrialOffer, TrialView } from "@/types/trial";

export type { TrialOffer } from "@/types/trial";

const TX = { maxWait: 10_000, timeout: 15_000 };

/** Where the student stands with the trial: one query (none for staff). */
export async function getTrialState(userId: string, now: Date = new Date(), days: number = trialDays()): Promise<TrialState> {
  if (days <= 0) return { kind: "off" };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, emailVerified: true } });
  if (!user || user.role !== "USER") return { kind: "off" };
  const subscriptions = await prisma.subscription.findMany({
    where: { userId },
    select: { id: true, facultyYearId: true, source: true, startsAt: true, expiresAt: true },
  });
  return trialState({ role: user.role, emailVerified: user.emailVerified !== null, days, subscriptions, now });
}

/**
 * A visible year of a visible faculty (what the subscription page sells, T5), 1st to 6th year
 * only: no free trial on Résidanat (owner decision, part 2).
 */
const onSale = (facultyId: string) => ({
  facultyId,
  isActive: true,
  faculty: { isActive: true },
  studyYear: { unlocksAllYears: false },
});

/**
 * The levels a trial may be started on in this faculty, in level order, each saying whether
 * another visible faculty opens the same level (visits, part 2's generic line).
 */
export async function getTrialOffers(facultyId: string): Promise<TrialOffer[]> {
  const years = await prisma.facultyYear.findMany({
    where: onSale(facultyId),
    orderBy: { studyYear: { sortOrder: "asc" } },
    select: {
      id: true,
      studyYear: {
        select: {
          name: true,
          slug: true,
          unlocksAllYears: true,
          facultyYears: { where: { facultyId: { not: facultyId }, isActive: true, faculty: { isActive: true } }, select: { id: true }, take: 1 },
        },
      },
    },
  });
  return years.map(({ id, studyYear: { facultyYears, ...level } }) => ({
    facultyYearId: id,
    ...level,
    openElsewhere: facultyYears.length > 0,
  }));
}

const PERIOD_SELECT = {
  id: true,
  facultyYearId: true,
  source: true,
  startsAt: true,
  expiresAt: true,
  facultyYear: {
    select: { faculty: { select: { name: true, slug: true } }, studyYear: { select: { name: true, slug: true, unlocksAllYears: true } } },
  },
} as const;

/**
 * What the student screens show about the trial (shell data): the welcome offers of this faculty,
 * the running trial or the one that just ended. Students only (the caller skips staff and reads
 * `emailVerified` with the user it already loads): one query, plus the offers when eligible.
 */
export async function getTrialView(
  userId: string,
  facultyId: string,
  emailVerified: boolean,
  now: Date = new Date(),
  days: number = trialDays(),
): Promise<TrialView | null> {
  if (days <= 0 || !emailVerified) return null;
  const periods = await prisma.subscription.findMany({ where: { userId }, select: PERIOD_SELECT });
  const state = trialState({ role: "USER", emailVerified, days, subscriptions: periods, now });
  if (state.kind === "eligible") return { kind: "welcome", days, offers: await getTrialOffers(facultyId) };
  if (state.kind !== "running" && state.kind !== "ended") return null;

  const trial = periods.find((p) => p.id === state.subscriptionId)!;
  const { faculty, studyYear } = trial.facultyYear;
  const period = {
    subscriptionId: trial.id,
    facultyYearId: trial.facultyYearId,
    levelLabel: `${studyYear.name} · ${faculty.name}`,
    levelShortLabel: `${levelShort(studyYear)} ${faculty.name}`,
    levelName: studyYear.name,
    levelSlug: studyYear.slug,
    unlocksAllYears: studyYear.unlocksAllYears,
    facultyName: faculty.name,
    facultySlug: faculty.slug,
    startsAt: trial.startsAt.toISOString(),
    expiresAt: trial.expiresAt.toISOString(),
  };
  if (state.kind === "ended") return { kind: "ended", days, ...period };
  const paidNext = periods.some((p) => p.source !== "TRIAL" && p.startsAt >= trial.startsAt);
  return { kind: "running", days, paidNext, ...period };
}

/**
 * Of these faculty years, the ones whose only periods for the student were trials: a locked
 * session there says "Activer" instead of "Renouveler" (part 2).
 */
export async function trialOnlyYearIds(userId: string, facultyYearIds: string[]): Promise<Set<string>> {
  if (facultyYearIds.length === 0) return new Set();
  const periods = await prisma.subscription.findMany({
    where: { userId, facultyYearId: { in: facultyYearIds } },
    select: { facultyYearId: true, source: true },
  });
  const paid = new Set(periods.filter((p) => p.source !== "TRIAL").map((p) => p.facultyYearId));
  return new Set(periods.filter((p) => p.source === "TRIAL" && !paid.has(p.facultyYearId)).map((p) => p.facultyYearId));
}

export type StartTrialResult =
  | { ok: true; subscriptionId: string; expiresAt: Date; facultySlug: string; levelSlug: string }
  | { ok: false; code: TrialRefusal };

class Refused extends Error {
  constructor(readonly code: TrialRefusal) {
    super(code);
  }
}

function isOneTrialViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/**
 * Starts the trial on one level of this faculty. The advisory lock per user serializes two clicks;
 * the partial unique index `subscriptions_one_trial` catches the rest (another instance).
 */
export async function startTrial(
  userId: string,
  facultyId: string,
  facultyYearId: string,
  now: Date = new Date(),
  days: number = trialDays(),
): Promise<StartTrialResult> {
  if (days <= 0) return { ok: false, code: "off" };
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`trial:${userId}`}))`;

      const [user, subs, year] = await Promise.all([
        tx.user.findUnique({ where: { id: userId }, select: { role: true, emailVerified: true } }),
        tx.subscription.findMany({ where: { userId }, select: { source: true } }),
        tx.facultyYear.findFirst({
          where: { id: facultyYearId, ...onSale(facultyId) },
          select: { id: true, faculty: { select: { slug: true } }, studyYear: { select: { slug: true } } },
        }),
      ]);
      if (!user || user.role !== "USER") throw new Refused("not-student");
      if (!user.emailVerified) throw new Refused("unverified");
      if (subs.some((s) => s.source === "TRIAL")) throw new Refused("already-used");
      if (subs.length > 0) throw new Refused("has-subscription");
      if (!year) throw new Refused("not-on-sale");

      const { expiresAt } = trialWindow(now, days);
      const created = await grantYear(tx, userId, year.id, { source: "TRIAL" }, now, { kind: "until", end: expiresAt });
      await writeAudit(tx, {
        actorId: userId,
        action: "CREATE",
        entityType: "subscription",
        entityId: created.id,
        facultyId,
        after: {
          userId,
          facultyYearId: year.id,
          source: "TRIAL",
          startsAt: created.startsAt.toISOString(),
          expiresAt: created.expiresAt.toISOString(),
        },
      });
      return { ok: true as const, subscriptionId: created.id, expiresAt: created.expiresAt, facultySlug: year.faculty.slug, levelSlug: year.studyYear.slug };
    }, TX);
  } catch (error) {
    if (error instanceof Refused) return { ok: false, code: error.code };
    if (isOneTrialViolation(error)) return { ok: false, code: "already-used" };
    throw error;
  }
}
