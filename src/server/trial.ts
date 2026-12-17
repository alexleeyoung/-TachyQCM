import "server-only";

// Free trial (free-trial part 1). No Next import, so the check scripts load it.

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { trialDays, trialState, trialWindow, type TrialRefusal, type TrialState } from "@/lib/subscriptions/trial";
import { writeAudit } from "@/server/audit";
import { grantYear } from "@/server/subscriptions";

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

export interface TrialOffer {
  facultyYearId: string;
  name: string;
  slug: string;
  unlocksAllYears: boolean;
}

/** A visible year of a visible faculty: what the subscription page sells (T5). */
const onSale = (facultyId: string) => ({ facultyId, isActive: true, faculty: { isActive: true } });

/** The levels a trial may be started on in this faculty, in level order. */
export async function getTrialOffers(facultyId: string): Promise<TrialOffer[]> {
  const years = await prisma.facultyYear.findMany({
    where: onSale(facultyId),
    orderBy: { studyYear: { sortOrder: "asc" } },
    select: { id: true, studyYear: { select: { name: true, slug: true, unlocksAllYears: true } } },
  });
  return years.map((y) => ({ facultyYearId: y.id, ...y.studyYear }));
}

export type StartTrialResult =
  | { ok: true; expiresAt: Date; facultySlug: string; levelSlug: string }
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
      return { ok: true as const, expiresAt: created.expiresAt, facultySlug: year.faculty.slug, levelSlug: year.studyYear.slug };
    }, TX);
  } catch (error) {
    if (error instanceof Refused) return { ok: false, code: error.code };
    if (isOneTrialViolation(error)) return { ok: false, code: "already-used" };
    throw error;
  }
}
