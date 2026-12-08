// Reports inbox (admin part 12): tabs, priority order, main reason, the "suspect" rule
// (G5) and the inbox's URL state and keys. Pure: shared by the server, the client and the tests.

import { tableStateFromParams, type TableConfig, type TableState } from "@/lib/admin/table-url";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import type { OptionStats, ReportReasonCode } from "@/types/player";

// ------------------------------------------------------------
// Tabs and reasons
// ------------------------------------------------------------

export const REPORT_TABS = ["open", "fixed", "rejected", "suspect"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

/** The report status each tab lists ("suspect" lists questions, not reports). */
export const TAB_STATUS = { open: "OPEN", fixed: "FIXED", rejected: "REJECTED", suspect: null } as const satisfies Record<
  ReportTab,
  "OPEN" | "FIXED" | "REJECTED" | null
>;

export function reportTabFromParams(params: Params): ReportTab {
  return oneOf(REPORT_TABS, [first(params.tab) ?? ""])[0] ?? "open";
}

export function reportTabLabels(counts: Record<ReportTab, number>): Record<ReportTab, string> {
  return {
    open: `Ouverts (${counts.open})`,
    fixed: "Corrigés",
    rejected: "Rejetés",
    suspect: `Suspectes (${counts.suspect})`,
  };
}

/** Most urgent first: a wrong correction memorized by students is the worst bug of the app. */
export const REPORT_REASONS: readonly ReportReasonCode[] = ["WRONG_ANSWER", "IMAGE_MISSING", "OUTDATED", "TYPO", "OTHER"];

export const REASON_LABELS: Record<ReportReasonCode, string> = {
  WRONG_ANSWER: "Réponse fausse",
  IMAGE_MISSING: "Image manquante",
  OUTDATED: "Obsolète",
  TYPO: "Faute",
  OTHER: "Autre",
};

/** The reason with the most reports; on a tie, the most urgent one. Null without reports. */
export function mainReason(reasons: Partial<Record<ReportReasonCode, number>>): ReportReasonCode | null {
  let best: ReportReasonCode | null = null;
  for (const reason of REPORT_REASONS) {
    const n = reasons[reason] ?? 0;
    if (n > 0 && (best === null || n > (reasons[best] ?? 0))) best = reason;
  }
  return best;
}

// ------------------------------------------------------------
// Priority order
// ------------------------------------------------------------

export interface PriorityItem {
  questionId: string;
  reasons: Partial<Record<ReportReasonCode, number>>;
  count: number;
  /** ISO: the first report still waiting (oldest = waiting longest). */
  oldestAt: string | null;
  /** ISO: closed tabs only. */
  handledAt?: string | null;
  suspect?: { share: number } | null;
}

/**
 * Open reports: wrong-answer reports first, then the most reported, then the ones waiting
 * longest. Closed tabs: latest closing first. "Suspectes": highest wrong share first.
 */
export function compareReportGroups(tab: ReportTab, a: PriorityItem, b: PriorityItem): number {
  if (tab === "suspect") return (b.suspect?.share ?? 0) - (a.suspect?.share ?? 0) || a.questionId.localeCompare(b.questionId);
  if (tab !== "open") return (b.handledAt ?? "").localeCompare(a.handledAt ?? "") || a.questionId.localeCompare(b.questionId);
  const wrong = (g: PriorityItem) => ((g.reasons.WRONG_ANSWER ?? 0) > 0 ? 1 : 0);
  return (
    wrong(b) - wrong(a) ||
    b.count - a.count ||
    (a.oldestAt ?? "").localeCompare(b.oldestAt ?? "") ||
    a.questionId.localeCompare(b.questionId)
  );
}

export function sortReportGroups<T extends PriorityItem>(tab: ReportTab, groups: readonly T[]): T[] {
  return [...groups].sort((a, b) => compareReportGroups(tab, a, b));
}

// ------------------------------------------------------------
// G5: questions most students answer "wrong" the same way
// ------------------------------------------------------------

/** Below this many answers the shares say little. */
export const SUSPECT_MIN_ANSWERS = 20;
/** An option marked wrong chosen by at least this share of answers (%). */
export const SUSPECT_SHARE = 60;

/** The wrong option most chosen, when it reaches the threshold. QROC answers have no options. */
export function suspectOption(stats: OptionStats | null, correctLabels: readonly string[]): { label: string; share: number; total: number } | null {
  if (!stats || stats.total < SUSPECT_MIN_ANSWERS) return null;
  let best: { label: string; share: number } | null = null;
  for (const [label, share] of Object.entries(stats.byLabel)) {
    if (correctLabels.includes(label) || share < SUSPECT_SHARE) continue;
    if (!best || share > best.share || (share === best.share && label < best.label)) best = { label, share };
  }
  return best ? { ...best, total: stats.total } : null;
}

/** "61 % ont choisi B (marquée fausse)" */
export function suspectText(suspect: { label: string; share: number }): string {
  return `${suspect.share} % ont choisi ${suspect.label} (marquée fausse)`;
}

// ------------------------------------------------------------
// URL state (filters kept across tabs)
// ------------------------------------------------------------

export const REPORT_FILTER_KEYS = ["reason", "level", "module", "kind", "author"] as const;
export type ReportFilter = (typeof REPORT_FILTER_KEYS)[number];

export const REPORT_TABLE: TableConfig<"priority", ReportFilter> = {
  sorts: ["priority"],
  defaultSort: "priority",
  filters: { reason: REPORT_REASONS, level: null, module: null, kind: SOURCE_KINDS, author: null },
};

export type ReportState = TableState<"priority", ReportFilter>;

export function reportStateFromParams(params: Params): ReportState {
  return tableStateFromParams(params, REPORT_TABLE);
}

/** The filter params to keep when switching tab. */
export function keptReportParams(params: Params): Record<string, string | null> {
  const kept: Record<string, string | null> = { q: first(params.q) ?? null };
  for (const key of REPORT_FILTER_KEYS) kept[key] = first(params[key]) ?? null;
  return kept;
}

/** Groups loaded at once per tab (the count says how many match). */
export const REPORT_LIST_SIZE = 200;

export const REJECT_NOTE_MAX = 1000;

// ------------------------------------------------------------
// Links
// ------------------------------------------------------------

export function reportsPath(slug: string, params: Record<string, string> = {}): string {
  const search = new URLSearchParams(params).toString();
  return adminFacultyPath(slug, `/reports${search ? `?${search}` : ""}`);
}

/** The editor, coming back to the inbox on this question after saving (then "Corrigé" is highlighted). */
export function reportEditorPath(slug: string, questionId: string): string {
  return adminFacultyPath(slug, `/questions/${questionId}?from=reports`);
}

/** Where the editor goes back to after saving. */
export function reportsBackPath(slug: string, questionId: string): string {
  return reportsPath(slug, { id: questionId, saved: "1" });
}

// ------------------------------------------------------------
// Keyboard
// ------------------------------------------------------------

export type ReportKeyAction = "next" | "previous" | "edit" | "fixed" | "reject";

export function reportKeyAction(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; typing: boolean }): ReportKeyAction | null {
  if (event.typing || event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key.toLowerCase()) {
    case "j":
      return "next";
    case "k":
      return "previous";
    case "e":
      return "edit";
    case "f":
      return "fixed";
    case "r":
      return "reject";
    default:
      return null;
  }
}
