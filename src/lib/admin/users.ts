// Users (admin part 11): list URL state, statuses, role / delete guards, ending a period.
// Pure: shared by the pages, the services, the tests and the check script.

import { validDay } from "@/lib/admin/question-bank";
import { tableStateFromParams, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { formatShortDate } from "@/lib/format";
import { first, type Params } from "@/lib/sessions/url";
import type { DeletionCounts, PeriodStatus, UserStatus } from "@/types/admin-users";

export const USERS_PATH = "/admin/users";

export function userPath(id: string): string {
  return `${USERS_PATH}/${encodeURIComponent(id)}`;
}

// ------------------------------------------------------------
// Labels
// ------------------------------------------------------------

export { ROLE_LABELS };

export const USER_STATUSES = ["subscribed", "expired", "never"] as const satisfies readonly UserStatus[];

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  subscribed: "Abonné",
  expired: "Expiré",
  never: "Jamais abonné",
};

export const USER_STATUS_BADGE = { subscribed: "userSubscribed", expired: "userExpired", never: "userNever" } as const satisfies Record<UserStatus, string>;

export const PERIOD_BADGE = { active: "periodActive", upcoming: "periodUpcoming", expired: "periodEnded" } as const satisfies Record<PeriodStatus, string>;

/** "Amine Benali" → "AB"; no name → the email's first letter. */
export function initialsOf(name: string | null, email: string): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return email.slice(0, 1).toUpperCase();
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

// ------------------------------------------------------------
// List: URL state
// ------------------------------------------------------------

export const USER_SORTS = ["recent", "activity", "name"] as const;
export type UserSort = (typeof USER_SORTS)[number];

export const USER_SORT_LABELS: Record<UserSort, string> = {
  recent: "Plus récents",
  activity: "Dernière activité",
  name: "Nom",
};

export const USER_ROLES = ["USER", "SUB_ADMIN", "ADMIN"] as const satisfies readonly Role[];

/** "Inactif depuis 30 jours": no session written and no login for 30 days. */
export const INACTIVE_DAYS = 30;

type UserFilter = "role" | "faculty" | "level" | "status" | "verified" | "activity";

export const USER_TABLE: TableConfig<UserSort, UserFilter> = {
  sorts: USER_SORTS,
  defaultSort: "recent",
  // Faculties and levels are ids, checked by the SQL itself (an unknown id matches nobody)
  filters: {
    role: USER_ROLES,
    faculty: null,
    level: null,
    status: USER_STATUSES,
    verified: ["yes", "no"],
    activity: ["inactive"],
  },
};

/** Account creation date range (Algiers days, both ends included). */
export const USER_DATE_KEYS = ["from", "to"] as const;

export interface UsersState extends TableState<UserSort, UserFilter> {
  from: string | null;
  to: string | null;
}

export function usersStateFromParams(params: Params): UsersState {
  return { ...tableStateFromParams(params, USER_TABLE), from: validDay(first(params.from)), to: validDay(first(params.to)) };
}

// ------------------------------------------------------------
// Statuses
// ------------------------------------------------------------

/** Abonné when a period runs now; Expiré when there are periods but none runs; else Jamais abonné. */
export function userStatus(periods: readonly { startsAt: Date; expiresAt: Date }[], now: Date): UserStatus {
  if (periods.length === 0) return "never";
  return periods.some((p) => periodStatus(p, now) === "active") ? "subscribed" : "expired";
}

export function periodStatus(period: { startsAt: Date; expiresAt: Date }, now: Date): PeriodStatus {
  if (period.expiresAt.getTime() <= now.getTime()) return "expired";
  return period.startsAt.getTime() > now.getTime() ? "upcoming" : "active";
}

// ------------------------------------------------------------
// Guards (the services check them again inside their transaction)
// ------------------------------------------------------------

/** Roles the UI can give: admin promotion is done by the owner in the database (decision U5). */
export const ASSIGNABLE_ROLES = ["USER", "SUB_ADMIN"] as const satisfies readonly Role[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

interface RoleChange {
  actorId: string;
  target: { id: string; role: Role };
  role: AssignableRole;
  /** Admins in the database, the target included. */
  adminCount: number;
  facultyCount: number;
}

/** Why a role change is refused, or null. */
export function roleChangeProblem(change: RoleChange): string | null {
  if (change.actorId === change.target.id) return "Tu ne peux pas changer ton propre rôle.";
  if (change.target.role === change.role) return `Ce compte est déjà ${ROLE_LABELS[change.role].toLowerCase()}.`;
  if (change.target.role === "ADMIN" && change.adminCount <= 1) return "C'est le dernier admin : il ne peut pas perdre ce rôle.";
  if (change.role === "SUB_ADMIN" && change.facultyCount === 0) return "Choisis au moins une faculté pour le sous-admin.";
  return null;
}

/** Why a deletion is refused, or null. */
export function deletionProblem(input: { actorId: string; target: { id: string; role: Role }; adminCount: number }): string | null {
  if (input.actorId === input.target.id) return "Tu ne peux pas supprimer ton propre compte.";
  if (input.target.role === "ADMIN" && input.adminCount <= 1) return "C'est le dernier admin : son compte ne peut pas être supprimé.";
  return null;
}

/** A sub admin keeps at least one faculty (E3): to remove the last one, change the role. */
export function staffRemovalProblem(role: Role, assignedCount: number): string | null {
  if (role === "SUB_ADMIN" && assignedCount <= 1) return "Un sous-admin garde au moins une faculté. Pour tout retirer, change son rôle en Étudiant.";
  return null;
}

// ------------------------------------------------------------
// Ending / shortening a period
// ------------------------------------------------------------

/** One second: the shortest period the dates CHECK allows (`expires_at > starts_at`). */
const ONE_SECOND_MS = 1000;

/**
 * New dates of a period ended at `endAt` (now, or the end of a chosen day), or the refusal.
 * Never longer than before (to give more time, the admin grants a period). A period that hasn't
 * started and ends now becomes a 1-second period ending now, like a transfer.
 */
export function planEnd(
  period: { startsAt: Date; expiresAt: Date },
  endAt: Date,
  now: Date,
): { ok: true; startsAt: Date; expiresAt: Date } | { ok: false; error: string } {
  if (period.expiresAt.getTime() <= now.getTime()) return { ok: false, error: "Cette période est déjà terminée." };
  if (endAt.getTime() >= period.expiresAt.getTime()) {
    return { ok: false, error: "La nouvelle fin doit être avant la fin actuelle. Pour donner plus de temps, offre une période." };
  }
  if (endAt.getTime() < now.getTime()) return { ok: false, error: "La nouvelle fin ne peut pas être dans le passé." };
  if (endAt.getTime() > period.startsAt.getTime()) return { ok: true, startsAt: period.startsAt, expiresAt: endAt };
  if (endAt.getTime() === now.getTime()) {
    return { ok: true, startsAt: new Date(endAt.getTime() - ONE_SECOND_MS), expiresAt: endAt };
  }
  return { ok: false, error: `Cette période commence le ${formatShortDate(period.startsAt.toISOString())} : choisis une fin après cette date, ou termine-la maintenant.` };
}

// ------------------------------------------------------------
// Audit rows of subscriptions → reasons shown on the user page
// ------------------------------------------------------------

export interface SubscriptionAuditRow {
  entityId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "PUBLISH";
  actorId: string | null;
  createdAt: Date;
  after: unknown;
}

export interface SubscriptionNotes {
  grantReason: Map<string, string>;
  /** New subscription id → the transferred one's id. */
  transferredFrom: Map<string, string>;
  /** Latest admin end of a period. */
  ended: Map<string, { reason: string; actorId: string | null; at: Date }>;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Grant reasons, transfer origins and admin ends, read from the `subscription` audit rows. */
export function subscriptionNotes(rows: readonly SubscriptionAuditRow[]): SubscriptionNotes {
  const notes: SubscriptionNotes = { grantReason: new Map(), transferredFrom: new Map(), ended: new Map() };
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const row of sorted) {
    const after = record(row.after);
    if (!after) continue;
    if (row.action === "CREATE" && typeof after.reason === "string") notes.grantReason.set(row.entityId, after.reason);
    if (row.action !== "UPDATE") continue;
    const transfer = record(after.transferredTo);
    if (transfer && typeof transfer.subscriptionId === "string") notes.transferredFrom.set(transfer.subscriptionId, row.entityId);
    if (after.ended === true && typeof after.reason === "string") {
      notes.ended.set(row.entityId, { reason: after.reason, actorId: row.actorId, at: row.createdAt });
    }
  }
  return notes;
}

// ------------------------------------------------------------
// Deletion dialog
// ------------------------------------------------------------

function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
}

/** What goes and what stays, in the dialog's words. */
export function deletionSummary(c: DeletionCounts): { deleted: string[]; kept: string[] } {
  return {
    deleted: [
      count(c.sessions, "session", "sessions") + ` (${count(c.answers, "réponse", "réponses")})`,
      count(c.favorites, "favori", "favoris"),
      count(c.notes, "note", "notes"),
      count(c.subscriptions, "abonnement", "abonnements"),
      count(c.reports, "signalement", "signalements"),
    ],
    kept: [
      `${count(c.payments + c.receipts, "paiement ou reçu", "paiements et reçus")} (sans le nom du compte)`,
      `${count(c.codes, "code activé", "codes activés")} (restent utilisés)`,
      `${count(c.questions, "question écrite", "questions écrites")}`,
      "le journal d'audit",
    ],
  };
}
