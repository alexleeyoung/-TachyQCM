"use client";

import { TableToolbar, type ToolbarFilter } from "@/components/admin/kit/TableToolbar";
import { ESCALATED_VALUE, REASON_LABELS, REPORT_REASONS, type ReportTab } from "@/lib/admin/reports";
import { SOURCE_KIND_LABELS, SOURCE_KINDS } from "@/lib/sessions/filters";
import type { BankOptions } from "@/types/admin-question-bank";

interface ReportFiltersProps {
  tab: ReportTab;
  options: BankOptions;
  levels: string[];
  /** The sub admin's inbox: only their questions (no "Auteur"), nothing to escalate to themselves. */
  workspace?: boolean;
}

/** Reason, level, module (of the chosen levels), exam type, author and escalation; all in the URL, kept across tabs. */
export function ReportFilters({ tab, options, levels, workspace = false }: ReportFiltersProps) {
  const modules = levels.length > 0 ? options.modules.filter((m) => levels.includes(m.levelId)) : options.modules;
  const filters: ToolbarFilter[] = [
    // R2: escalations wait on open reports
    ...(tab === "open" && !workspace ? [{ key: "escalated", label: "Escalade", options: [{ value: ESCALATED_VALUE, label: "Escaladés" }] }] : []),
    // Questions nobody reported have no reason
    ...(tab === "suspect" ? [] : [{ key: "reason", label: "Motif", options: REPORT_REASONS.map((r) => ({ value: r, label: REASON_LABELS[r] })) }]),
    { key: "level", label: "Niveau", options: options.levels },
    { key: "module", label: "Module", options: modules },
    { key: "kind", label: "Type d'examen", options: SOURCE_KINDS.map((k) => ({ value: k, label: SOURCE_KIND_LABELS[k] })) },
    { key: "author", label: "Auteur", options: workspace ? [] : options.authors },
  ].filter((f) => f.options.length > 0);

  return <TableToolbar searchLabel="Rechercher une question signalée" searchPlaceholder="Rechercher dans l'énoncé ou les options…" filters={filters} />;
}
