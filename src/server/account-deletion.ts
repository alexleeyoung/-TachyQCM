import "server-only";

import bcrypt from "bcryptjs";

import { canDeleteOwnAccount, daysLeft, deleteWordMatches } from "@/lib/auth/delete-account";
import type { Role } from "@/lib/auth/roles";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { deletePublicObject, isPublicStorageConfigured } from "@/lib/r2";
import { writeAudit } from "@/server/audit";

export interface RunningAccess {
  label: string;
  expiresAt: Date;
  daysLeft: number;
}

export interface AccountDeletionInfo {
  email: string;
  role: Role;
  hasPassword: boolean;
  /** Faculty years with time left, latest expiry each (future renewals included). */
  running: RunningAccess[];
  counts: { sessions: number; answers: number; comments: number; favorites: number };
}

/** What the "Supprimer mon compte" card and dialog show. Null when the account is gone. */
export async function getAccountDeletionInfo(userId: string, now = new Date()): Promise<AccountDeletionInfo | null> {
  const [user, answers] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        role: true,
        passwordHash: true,
        subscriptions: {
          where: { expiresAt: { gt: now } },
          select: {
            facultyYearId: true,
            expiresAt: true,
            facultyYear: { select: { studyYear: { select: { name: true, slug: true } }, faculty: { select: { name: true } } } },
          },
        },
        _count: { select: { studySessions: true, comments: true, favorites: true } },
      },
    }),
    prisma.sessionQuestion.count({ where: { session: { userId }, answeredAt: { not: null } } }),
  ]);
  if (!user) return null;

  const byYear = new Map<string, RunningAccess>();
  for (const s of user.subscriptions) {
    const current = byYear.get(s.facultyYearId);
    if (current && current.expiresAt >= s.expiresAt) continue;
    byYear.set(s.facultyYearId, {
      label: `${levelShort(s.facultyYear.studyYear)} · ${s.facultyYear.faculty.name}`,
      expiresAt: s.expiresAt,
      daysLeft: daysLeft(s.expiresAt, now),
    });
  }

  return {
    email: user.email,
    role: user.role,
    hasPassword: user.passwordHash !== null,
    running: [...byYear.values()].sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime()),
    counts: {
      sessions: user._count.studySessions,
      answers,
      comments: user._count.comments,
      favorites: user._count.favorites,
    },
  };
}

export type DeleteOwnAccountOutcome = "ok" | "wrong-password" | "wrong-word" | "staff" | "missing";

/**
 * Deletes the signed-in student's account with the schema's rules (same as the admin delete):
 * sessions, answers, stats, favorites, notes, comments, notifications and subscriptions go;
 * payments, receipts, used codes and audit rows stay. Accounts with a password confirm with it,
 * Google-only accounts with the word SUPPRIMER (D1). Staff can't (D2).
 */
export async function deleteOwnAccount(userId: string, confirmation: string): Promise<DeleteOwnAccountOutcome> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, role: true, passwordHash: true, avatarKey: true },
  });
  if (!user) return "missing";
  if (!canDeleteOwnAccount(user.role)) return "staff";
  if (user.passwordHash) {
    if (!(await bcrypt.compare(confirmation, user.passwordHash))) return "wrong-password";
  } else if (!deleteWordMatches(confirmation)) {
    return "wrong-word";
  }

  const deleted = await prisma.$transaction(
    async (tx) => {
      const answers = await tx.sessionQuestion.count({ where: { session: { userId }, answeredAt: { not: null } } });
      const counts = await tx.user.findUnique({
        where: { id: userId },
        select: { _count: { select: { studySessions: true, subscriptions: true, comments: true, payments: true, paymentProofs: true } } },
      });
      if (!counts) return false;
      // Written first: the row's actor is set to null when the user goes (SetNull)
      await writeAudit(tx, {
        actorId: userId,
        action: "DELETE",
        entityType: "user",
        entityId: userId,
        before: { email: user.email, role: user.role, self: true, counts: { ...counts._count, answers } },
      });
      await tx.verificationToken.deleteMany({ where: { identifier: user.email } });
      // Compare-and-set: a password or role changed meanwhile refuses the delete
      const removed = await tx.user.deleteMany({ where: { id: userId, role: "USER", passwordHash: user.passwordHash } });
      if (removed.count !== 1) throw new ChangedMeanwhile();
      return true;
    },
    { timeout: 15_000 },
  ).catch((error: unknown) => {
    if (error instanceof ChangedMeanwhile) return false;
    throw error;
  });
  if (!deleted) return user.passwordHash ? "wrong-password" : "missing";

  if (user.avatarKey && isPublicStorageConfigured()) {
    await deletePublicObject(user.avatarKey).catch((e) => console.error("[account] photo delete failed", e));
  }
  return "ok";
}

/** Rolls the transaction back (the audit row included). */
class ChangedMeanwhile extends Error {}
