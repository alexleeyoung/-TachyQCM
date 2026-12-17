import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { levelNotOpenMessage, planTransfer, type TransferPlan } from "@/lib/subscriptions/transfer";
import { CHANGED_MEANWHILE } from "@/server/admin/structure";
import { writeAudit } from "@/server/audit";
import { sendSubscriptionTransferredEmail } from "@/server/email";
import { notifyActivation } from "@/server/subscription-notifications";
import type { TransferPreview, TransferSearchResult } from "@/types/admin-subscriptions";

type Db = Prisma.TransactionClient | typeof prisma;

/** Interactive transactions here: the default 5 s is too short on a slow network. */
const TX = { timeout: 15_000 };

const LEVEL = { select: { name: true, slug: true, unlocksAllYears: true } } as const;

export const TRIAL_NOT_TRANSFERABLE = "Un essai gratuit ne peut pas être transféré.";

// ------------------------------------------------------------
// Faculty transfer (I5): "Transférer un abonnement"
// ------------------------------------------------------------

/** Step 1–2 of the dialog: the student by email, their running or upcoming subscriptions, and the faculties. */
export async function findTransferStudent(email: string, now: Date = new Date()): Promise<TransferSearchResult> {
  const [user, faculties] = await Promise.all([
    prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
      select: {
        id: true,
        email: true,
        name: true,
        subscriptions: {
          where: { expiresAt: { gt: now } },
          orderBy: [{ facultyYear: { faculty: { sortOrder: "asc" } } }, { startsAt: "asc" }],
          select: {
            id: true,
            startsAt: true,
            expiresAt: true,
            facultyYear: { select: { facultyId: true, faculty: { select: { name: true } }, studyYear: LEVEL } },
          },
        },
      },
    }),
    prisma.faculty.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);
  return {
    faculties,
    student: user && {
      id: user.id,
      email: user.email,
      name: user.name,
      subscriptions: user.subscriptions.map((s) => ({
        id: s.id,
        label: `${levelShort(s.facultyYear.studyYear)} · ${s.facultyYear.faculty.name}`,
        facultyId: s.facultyYear.facultyId,
        startsAt: s.startsAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        upcoming: s.startsAt > now,
      })),
    },
  };
}

interface LoadedTransfer {
  sub: { id: string; userId: string; email: string; facultyYearId: string; startsAt: Date; expiresAt: Date };
  level: { name: string; slug: string; unlocksAllYears: boolean };
  from: { id: string; name: string };
  to: { name: string; slug: string; facultyYearId: string };
  plan: TransferPlan;
}

/** Everything a transfer needs, with its refusals in French. Read again inside the transaction after the locks. */
async function loadTransfer(db: Db, subscriptionId: string, targetFacultyId: string, now: Date): Promise<LoadedTransfer> {
  const sub = await db.subscription.findUnique({
    where: { id: subscriptionId },
    select: {
      id: true,
      userId: true,
      facultyYearId: true,
      source: true,
      startsAt: true,
      expiresAt: true,
      user: { select: { email: true } },
      facultyYear: { select: { facultyId: true, studyYearId: true, faculty: { select: { name: true } }, studyYear: LEVEL } },
    },
  });
  if (!sub) throw new AdminError("Abonnement introuvable.");
  if (sub.source === "TRIAL") throw new AdminError(TRIAL_NOT_TRANSFERABLE);
  if (sub.expiresAt <= now) throw new AdminError("Cet abonnement est déjà terminé.");
  if (sub.facultyYear.facultyId === targetFacultyId) throw new AdminError("Choisis une autre faculté que celle de l'abonnement.");

  const target = await db.faculty.findUnique({
    where: { id: targetFacultyId },
    select: { name: true, slug: true, years: { where: { studyYearId: sub.facultyYear.studyYearId }, select: { id: true, isActive: true } } },
  });
  if (!target) throw new AdminError("Faculté introuvable.");
  const year = target.years[0];
  const level = sub.facultyYear.studyYear;
  if (!year?.isActive) throw new AdminError(levelNotOpenMessage(level, target.name));

  const latest = await db.subscription.findFirst({
    where: { userId: sub.userId, facultyYearId: year.id },
    orderBy: { expiresAt: "desc" },
    select: { expiresAt: true },
  });
  const plan = planTransfer(sub, latest?.expiresAt ?? null, now);
  if (!plan) throw new AdminError("Cet abonnement est déjà terminé.");

  return {
    sub: { id: sub.id, userId: sub.userId, email: sub.user.email, facultyYearId: sub.facultyYearId, startsAt: sub.startsAt, expiresAt: sub.expiresAt },
    level,
    from: { id: sub.facultyYear.facultyId, name: sub.facultyYear.faculty.name },
    to: { name: target.name, slug: target.slug, facultyYearId: year.id },
    plan,
  };
}

function previewOf(t: LoadedTransfer): TransferPreview {
  const short = levelShort(t.level);
  return {
    daysKept: t.plan.daysKept,
    fromLabel: `${short} · ${t.from.name}`,
    toLabel: `${short} · ${t.to.name}`,
    newExpiresAt: t.plan.next.expiresAt.toISOString(),
    expectedExpiresAt: t.sub.expiresAt.toISOString(),
  };
}

/** Step 3–4: refused when the level isn't open in the target faculty, else the days kept. */
export async function previewTransfer(subscriptionId: string, targetFacultyId: string, now: Date = new Date()): Promise<TransferPreview> {
  return previewOf(await loadTransfer(prisma, subscriptionId, targetFacultyId, now));
}

export interface TransferOptions {
  now?: Date;
  send?: typeof sendSubscriptionTransferredEmail;
}

/**
 * One transaction with `grantYear`'s advisory locks (both faculty years, in a fixed order):
 * the old period ends now (or, not started yet, is moved to a 1-second period ending now),
 * a new `ADMIN_GRANT` period on the target faculty year keeps the same time left, starting
 * now or at that year's current expiry. Nothing is deleted: the code, payment or receipt
 * stays on the old row. Refused when the subscription changed since the preview (`expected`).
 */
export async function transferSubscription(
  adminId: string,
  subscriptionId: string,
  targetFacultyId: string,
  expected: { expiresAt: string },
  options: TransferOptions = {},
): Promise<TransferPreview & { subscriptionId: string }> {
  const { now = new Date(), send = sendSubscriptionTransferredEmail } = options;

  const done = await prisma.$transaction(async (tx) => {
    const first = await loadTransfer(tx, subscriptionId, targetFacultyId, now);
    const keys = [first.sub.facultyYearId, first.to.facultyYearId].sort().map((id) => `grant:${first.sub.userId}:${id}`);
    for (const key of keys) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;

    const t = await loadTransfer(tx, subscriptionId, targetFacultyId, now);
    if (t.sub.expiresAt.toISOString() !== expected.expiresAt) throw new AdminError(CHANGED_MEANWHILE);

    const ended = await tx.subscription.updateMany({ where: { id: t.sub.id, expiresAt: t.sub.expiresAt }, data: t.plan.old });
    if (ended.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
    const created = await tx.subscription.create({
      data: {
        userId: t.sub.userId,
        facultyYearId: t.to.facultyYearId,
        source: "ADMIN_GRANT",
        grantedById: adminId,
        startsAt: t.plan.next.startsAt,
        expiresAt: t.plan.next.expiresAt,
      },
      select: { id: true },
    });
    await notifyActivation(tx, {
      subscriptionId: created.id,
      kind: "SUBSCRIPTION_TRANSFERRED",
      actorId: adminId,
      data: { fromFaculty: t.from.name },
      now,
    });
    await writeAudit(tx, {
      actorId: adminId,
      action: "UPDATE",
      entityType: "subscription",
      entityId: t.sub.id,
      facultyId: t.from.id,
      before: { facultyYearId: t.sub.facultyYearId, startsAt: t.sub.startsAt.toISOString(), expiresAt: t.sub.expiresAt.toISOString() },
      after: {
        startsAt: t.plan.old.startsAt.toISOString(),
        expiresAt: t.plan.old.expiresAt.toISOString(),
        transferredTo: {
          subscriptionId: created.id,
          facultyYearId: t.to.facultyYearId,
          startsAt: t.plan.next.startsAt.toISOString(),
          expiresAt: t.plan.next.expiresAt.toISOString(),
          daysKept: t.plan.daysKept,
        },
      },
    });
    return { t, subscriptionId: created.id };
  }, TX);

  const { t } = done;
  // After the commit: a failed email never undoes the transfer
  await send(t.sub.email, levelShort(t.level), t.to.name, t.to.slug, t.plan.next.expiresAt).catch((e) =>
    console.error("[transfer] email failed", e),
  );
  return { ...previewOf(t), subscriptionId: done.subscriptionId };
}
