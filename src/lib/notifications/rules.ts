// In-app notifications (comments part 4): pure rules shared by the service, the bell and the tests.

import { commentReasonLabel } from "@/lib/comments/moderation";
import { facultyPath } from "@/lib/faculty/paths";

export const NOTIFICATION_KINDS = ["COMMENT_UPVOTE", "COMMENT_REPLY", "TEAM_REPLY", "THREAD_REPLY", "COMMENT_PINNED", "COMMENT_REMOVED"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Settings page: one switch per kind. */
export const KIND_SETTINGS: Record<NotificationKind, { title: string; description: string }> = {
  COMMENT_UPVOTE: { title: "Votes « Utile »", description: "Quelqu'un a trouvé ton commentaire utile." },
  COMMENT_REPLY: { title: "Réponses à tes commentaires", description: "Un étudiant a répondu à ton commentaire." },
  TEAM_REPLY: { title: "Réponses de l'équipe", description: "L'équipe TachyQCM a répondu à ton commentaire." },
  THREAD_REPLY: { title: "Discussions suivies", description: "Une nouvelle réponse dans une discussion où tu as répondu." },
  COMMENT_PINNED: { title: "Commentaire épinglé", description: "L'équipe a épinglé ton commentaire en tête." },
  COMMENT_REMOVED: { title: "Commentaire retiré", description: "L'équipe a retiré ton commentaire, avec la raison." },
};

/** Last notifications shown in the bell. */
export const NOTIFICATIONS_SHOWN = 30;
/** A vote (or pin) by the same person on the same comment notifies once in this window. */
export const DEDUPE_MS = 24 * 60 * 60 * 1000;
/** Kinds where an undone and redone action must not notify twice. */
export const DEDUPED_KINDS: readonly NotificationKind[] = ["COMMENT_UPVOTE", "COMMENT_PINNED"];
/** People notified of a reply in a thread they replied in, at most. */
export const THREAD_FANOUT = 50;
/** The bell shows "9+" above this. */
export const BADGE_MAX = 9;

export function isKindOn(off: readonly string[], kind: NotificationKind): boolean {
  return !off.includes(kind);
}

export function badgeText(count: number): string {
  return count > BADGE_MAX ? `${BADGE_MAX}+` : String(count);
}

// ------------------------------------------------------------
// Merge rule (mirrors the SQL of `notify`)
// ------------------------------------------------------------

export interface UnreadRow {
  actorId: string | null;
  actorIds: string[];
  actorCount: number;
}

/**
 * A new action on an unread notification: the latest actor is shown, and the count is the
 * number of distinct people (the same person replying twice still counts once).
 */
export function mergeUnread(row: UnreadRow, actorId: string): UnreadRow {
  const actorIds = row.actorIds.includes(actorId) ? row.actorIds : [...row.actorIds, actorId];
  return { actorId, actorIds, actorCount: actorIds.length };
}

// ------------------------------------------------------------
// Who is notified of a reply
// ------------------------------------------------------------

export interface ReplyFanout {
  replierId: string;
  /** Author of the top-level comment. */
  rootAuthorId: string;
  /** Authors of the thread's earlier public replies, newest first. */
  participantIds: string[];
  /** The replier is an admin or a sub admin of the question's faculty. */
  team: boolean;
}

/**
 * The comment's author (team kind when the team replied), then everyone who already replied in
 * the thread ("… a aussi répondu"); never the replier, never twice.
 */
export function replyRecipients(f: ReplyFanout): { userId: string; kind: NotificationKind }[] {
  const out: { userId: string; kind: NotificationKind }[] = [];
  if (f.rootAuthorId !== f.replierId) out.push({ userId: f.rootAuthorId, kind: f.team ? "TEAM_REPLY" : "COMMENT_REPLY" });
  const seen = new Set([f.replierId, f.rootAuthorId]);
  for (const id of f.participantIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ userId: id, kind: "THREAD_REPLY" });
    if (out.length > THREAD_FANOUT) break;
  }
  return out;
}

// ------------------------------------------------------------
// Text and links
// ------------------------------------------------------------

export const TEAM_NAME = "L'équipe TachyQCM";

export interface NotificationTextInput {
  kind: NotificationKind;
  /** Latest actor's shown name (null = deleted account). */
  actorName: string | null;
  actorCount: number;
  /** The recipient's comment is a reply ("ta réponse"). */
  onReply: boolean;
  /** Moderator's reason code (removal). */
  reason: string | null;
}

/** "Amine B. et 4 autres", or "L'équipe TachyQCM" for team actions. */
export function actorsText(name: string | null, count: number): string {
  const who = name ?? "Un étudiant";
  const others = count - 1;
  if (others <= 0) return who;
  return `${who} et ${others} ${others > 1 ? "autres" : "autre"}`;
}

/** The sentence of a notification (the reply excerpt is shown apart). */
export function notificationText(n: NotificationTextInput): string {
  const yours = n.onReply ? "ta réponse" : "ton commentaire";
  const who = actorsText(n.actorName, n.actorCount);
  const many = n.actorCount > 1;
  switch (n.kind) {
    case "COMMENT_UPVOTE":
      return `${who} ${many ? "ont" : "a"} trouvé ${yours} utile`;
    case "COMMENT_REPLY":
      return `${who} ${many ? "ont" : "a"} répondu à ${yours}`;
    case "TEAM_REPLY":
      return `${TEAM_NAME} a répondu à ${yours}`;
    case "THREAD_REPLY":
      return `${who} ${many ? "ont" : "a"} aussi répondu dans une discussion que tu suis`;
    case "COMMENT_PINNED":
      return `${TEAM_NAME} a épinglé ${yours} en tête de la discussion`;
    case "COMMENT_REMOVED":
      return `${TEAM_NAME} a retiré ${yours} : ${commentReasonLabel(n.reason)}`;
  }
}

/** Team kinds show the team instead of a person. */
export function isTeamKind(kind: NotificationKind): boolean {
  return kind === "TEAM_REPLY" || kind === "COMMENT_PINNED" || kind === "COMMENT_REMOVED";
}

/** Account page (global, like /settings/…): one switch per kind. */
export const NOTIFICATION_SETTINGS_PATH = "/settings/notifications";

/** Read-only question page, opened on a comment. */
export function discussionPath(facultySlug: string, questionId: string, commentId?: string | null): string {
  const base = facultyPath(facultySlug, `/questions/${questionId}/discussion`);
  return commentId ? `${base}?comment=${encodeURIComponent(commentId)}` : base;
}
