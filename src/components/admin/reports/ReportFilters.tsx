"use client";

import { TableToolbar, type ToolbarFilter } from "@/components/admin/kit/TableToolbar";
import { REASON_LABELS, REPORT_REASONS, type ReportTab } from "@/lib/admin/reports";
import { SOURCE_KIND_LABELS, SOURCE_KINDS } from "@/lib/sessions/filters";
import type { BankOptions } from "@/types/admin-question-bank";

/** Reason, level, module (of the chosen levels), exam type and author; all in the URL, kept across tabs. */
export function ReportFilters({ tab, options, levels }: { tab: ReportTab; options: BankOptions; levels: string[] }) {
  const modules = levels.length > 0 ? options.modules.filter((m) => levels.includes(m.levelId)) : options.modules;
  const filters: ToolbarFilter[] = [
    // Questions nobody reported have no reason
    ...(tab === "suspect" ? [] : [{ key: "reason", label: "Motif", options: REPORT_REASONS.map((r) => ({ value: r, label: REASON_LABELS[r] })) }]),
    { key: "level", label: "Niveau", options: options.levels },
    { key: "module", label: "Module", options: modules },
    { key: "kind", label: "Type d'examen", options: SOURCE_KINDS.map((k) => ({ value: k, label: SOURCE_KIND_LABELS[k] })) },
    { key: "author", label: "Auteur", options: options.authors },
  ].filter((f) => f.options.length > 0);

  return <TableToolbar searchLabel="Rechercher une question signalée" searchPlaceholder="Rechercher dans l'énoncé ou les options…" filters={filters} />;
}
