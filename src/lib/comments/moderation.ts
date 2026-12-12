// Comments part 2: alerts, auto-hide, bans, the copy-paste check and the comments inbox's URL state
// and keys. Pure: shared by the server, the client and the tests.

import { tableStateFromParams, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { formatShortDate } from "@/lib/format";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { workFacultyPath, type WorkArea } from "@/lib/work/paths";

// ------------------------------------------------------------
// Reasons (alerts and moderators' decisions)
// ------------------------------------------------------------

export const COMMENT_REPORT_REASONS = ["INSULT", "SPAM", "WRONG_INFO", "SPOILER", "OTHER"] as const;
export type CommentReportReason = (typeof COMMENT_REPORT_REASONS)[number];

export const COMMENT_REASON_LABELS: Record<CommentReportReason, string> = {
  INSULT: "Insulte",
  SPAM: "Spam ou publicité",
  WRONG_INFO: "Information fausse",
  SPOILER: "Spoiler",
  OTHER: "Autre",
};

export function isCommentReason(value: unknown): value is CommentReportReason {
  return typeof value === "string" && (COMMENT_REPORT_REASONS as readonly string[]).includes(value);
}

/** The label of a stored reason (unknown or missing → "Autre"). */
export function commentReasonLabel(value: string | null | undefined): string {
  return isCommentReason(value) ? COMMENT_REASON_LABELS[value] : COMMENT_REASON_LABELS.OTHER;
}

/** Most open alerts first; on a tie, the most serious (the order above). */
export function mainCommentReason(reasons: Partial<Record<CommentReportReason, number>>): CommentReportReason | null {
  let best: CommentReportReason | null = null;
  for (const reason of COMMENT_REPORT_REASONS) {
    const n = reasons[reason] ?? 0;
    if (n > 0 && (best === null || n > (reasons[best] ?? 0))) best = reason;
  }
  return best;
}

export const REPORT_MESSAGE_MAX = 500;

// ------------------------------------------------------------
// Auto-hide
// ------------------------------------------------------------

/** Open alerts from different students that hide a comment without any staff action. */
export const AUTO_HIDE_ALERTS = 5;

/** Alerts a student may send per day (rate limit). */
export const DAILY_ALERTS = 20;

export function shouldAutoHide(openAlerts: number, reporterIsStaff: boolean): boolean {
  return reporterIsStaff || openAlerts >= AUTO_HIDE_ALERTS;
}

// ------------------------------------------------------------
// Where a comment stands
// ------------------------------------------------------------

/**
 * visible: everyone sees it. pending: hidden by the alerts, waiting for a moderator.
 * hidden: hidden by a moderator. deleted: deleted (by a moderator when hiddenById is set).
 */
export type CommentStatus = "visible" | "pending" | "hidden" | "deleted";

export function commentStatus(c: { hiddenAt: Date | string | null; hiddenById: string | null; deletedAt: Date | string | null }): CommentStatus {
  if (c.deletedAt) return "deleted";
  if (!c.hiddenAt) return "visible";
  return c.hiddenById ? "hidden" : "pending";
}

/** "Ton commentaire a été retiré : Information fausse" */
export function removedText(reason: string | null): string {
  return `Ton commentaire a été retiré : ${commentReasonLabel(reason)}.`;
}

export const PENDING_TEXT = "Masqué en attente de vérification";

// ------------------------------------------------------------
// Bans (M3)
// ------------------------------------------------------------

export const BAN_DURATIONS = ["7d", "30d", "forever"] as const;
export type BanDuration = (typeof BAN_DURATIONS)[number];

export const BAN_LABELS: Record<BanDuration, string> = { "7d": "7 jours", "30d": "30 jours", forever: "Définitif" };

/** A permanent ban is stored as a far date (one column, one comparison). */
export const FOREVER = new Date("9999-12-31T00:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

export function banUntil(duration: BanDuration, now: Date): Date {
  if (duration === "forever") return FOREVER;
  return new Date(now.getTime() + (duration === "7d" ? 7 : 30) * DAY_MS);
}

export function isBanned(until: Date | string | null | undefined, now: Date | number): boolean {
  if (!until) return false;
  return new Date(until).getTime() > (typeof now === "number" ? now : now.getTime());
}

export function isPermanentBan(until: Date | string): boolean {
  return new Date(until).getUTCFullYear() >= 9999;
}

/** "Tu ne peux plus commenter jusqu'au 20/12/2026." */
export function banText(until: Date | string): string {
  if (isPermanentBan(until)) return "Tu ne peux plus commenter.";
  return `Tu ne peux plus commenter jusqu'au ${formatShortDate(new Date(until).toISOString())}.`;
}

/** "jusqu'au 20/12/2026" / "définitivement", for the team. */
export function banSpan(until: Date | string): string {
  return isPermanentBan(until) ? "définitivement" : `jusqu'au ${formatShortDate(new Date(until).toISOString())}`;
}

// ------------------------------------------------------------
// Copy-paste spam (M4; owner decision: no bad-word filter)
// ------------------------------------------------------------

export const REPEAT_ERROR = "Tu as déjà publié ce commentaire. Évite de le répéter.";

/** The same body may be posted this many times per hour by one student; the next one is refused. */
export const MAX_SAME_BODY_PER_HOUR = 2;

export function isRepeatSpam(sameBodyLastHour: number): boolean {
  return sameBodyLastHour >= MAX_SAME_BODY_PER_HOUR;
}

// ------------------------------------------------------------
// Inbox: tabs, URL state, keys, links
// ------------------------------------------------------------

export const COMMENT_TABS = ["reported", "hidden", "all", "handled"] as const;
export type CommentTab = (typeof COMMENT_TABS)[number];

export function commentTabFromParams(params: Params): CommentTab {
  return oneOf(COMMENT_TABS, [first(params.tab) ?? ""])[0] ?? "reported";
}

export type CommentTabCounts = Record<CommentTab, number>;

/** Part 6: the inbox also has a "Profils" tab (reported profiles), outside the comment queue. */
export const INBOX_TABS = [...COMMENT_TABS, "profiles"] as const;
export type InboxTab = (typeof INBOX_TABS)[number];

export function inboxTabFromParams(params: Params): InboxTab {
  return oneOf(INBOX_TABS, [first(params.tab) ?? ""])[0] ?? "reported";
}

export function inboxTabLabels(counts: Pick<CommentTabCounts, "reported" | "hidden"> & { profiles: number }): Record<InboxTab, string> {
  return { ...commentTabLabels(counts), profiles: `Profils (${counts.profiles})` };
}

export function commentTabLabels(counts: Pick<CommentTabCounts, "reported" | "hidden">): Record<CommentTab, string> {
  return {
    reported: `Signalés (${counts.reported})`,
    hidden: `Masqués (${counts.hidden})`,
    all: "Tous les commentaires",
    handled: "Traités",
  };
}

/** "3 commentaires signalés · 1 masqué" */
export function queueSummary(counts: Pick<CommentTabCounts, "reported" | "hidden">): string {
  const s = (n: number) => (n > 1 ? "s" : "");
  return `${counts.reported} commentaire${s(counts.reported)} signalé${s(counts.reported)} · ${counts.hidden} masqué${s(counts.hidden)}`;
}

export const COMMENT_FILTER_KEYS = ["reason", "level", "module", "exam"] as const;
export type CommentFilter = (typeof COMMENT_FILTER_KEYS)[number];

export const COMMENT_TABLE: TableConfig<"default", CommentFilter> = {
  sorts: ["default"],
  defaultSort: "default",
  filters: { reason: COMMENT_REPORT_REASONS, level: null, module: null, exam: null },
};

export type CommentQueueState = TableState<"default", CommentFilter>;

export function commentStateFromParams(params: Params): CommentQueueState {
  return tableStateFromParams(params, COMMENT_TABLE);
}

/** The filter params kept when switching tab. */
export function keptCommentParams(params: Params): Record<string, string | null> {
  const kept: Record<string, string | null> = { q: first(params.q) ?? null };
  for (const key of COMMENT_FILTER_KEYS) kept[key] = first(params[key]) ?? null;
  return kept;
}

/** Comments loaded at once per tab (the count says how many match). */
export const COMMENT_LIST_SIZE = 200;

export interface QueueOrderItem {
  id: string;
  status: CommentStatus;
  reportCount: number;
  /** ISO: the oldest open alert. */
  oldestReportAt: string | null;
  createdAt: string;
  /** ISO: the latest decision (handled tab). */
  handledAt: string | null;
}

/**
 * Signalés: hidden ones first (students can't see them anymore), then most alerts, then waiting
 * longest. Masqués / Traités: latest decision first. Tous: newest first.
 */
export function compareQueueItems(tab: CommentTab, a: QueueOrderItem, b: QueueOrderItem): number {
  if (tab === "reported") {
    const hidden = (c: QueueOrderItem) => (c.status === "visible" ? 0 : 1);
    return (
      hidden(b) - hidden(a) ||
      b.reportCount - a.reportCount ||
      (a.oldestReportAt ?? "").localeCompare(b.oldestReportAt ?? "") ||
      a.id.localeCompare(b.id)
    );
  }
  if (tab === "all") return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
  return (b.handledAt ?? b.createdAt).localeCompare(a.handledAt ?? a.createdAt) || b.id.localeCompare(a.id);
}

export function sortQueueItems<T extends QueueOrderItem>(tab: CommentTab, items: readonly T[]): T[] {
  return [...items].sort((a, b) => compareQueueItems(tab, a, b));
}

export type ModerationKeyAction = "next" | "previous" | "keep" | "hide";

/** J / K move, G garde, M masque (never while typing or with a modifier). */
export function moderationKeyAction(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; typing: boolean }): ModerationKeyAction | null {
  if (event.typing || event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key.toLowerCase()) {
    case "j":
      return "next";
    case "k":
      return "previous";
    case "g":
      return "keep";
    case "m":
      return "hide";
    default:
      return null;
  }
}

/** What a moderator may do on a comment in this state. */
export function moderationActions(status: CommentStatus, openReports: number): { keep: boolean; hide: boolean; remove: boolean } {
  return {
    // Garder: alerts to reject, or a hidden comment to show again
    keep: status !== "deleted" && (openReports > 0 || status !== "visible"),
    hide: status === "visible" || status === "pending",
    remove: status !== "deleted",
  };
}

export function commentsPath(slug: string, params: Record<string, string> = {}, area: WorkArea = "admin"): string {
  const search = new URLSearchParams(params).toString();
  return workFacultyPath(area, slug, `/comments${search ? `?${search}` : ""}`);
}
