"use client";

import { TableToolbar, type ToolbarFilter } from "@/components/admin/kit/TableToolbar";
import { COMMENT_REASON_LABELS, COMMENT_REPORT_REASONS, type CommentTab } from "@/lib/comments/moderation";
import type { BankOptions } from "@/types/admin-question-bank";

interface CommentFiltersProps {
  tab: CommentTab;
  options: BankOptions;
  levels: string[];
  modules: string[];
}

/** Alert reason, level, module (of the chosen levels) and exam (of the chosen modules); in the URL, kept across tabs. */
export function CommentFilters({ tab, options, levels, modules: chosenModules }: CommentFiltersProps) {
  const modules = levels.length > 0 ? options.modules.filter((m) => levels.includes(m.levelId)) : options.modules;
  const exams = chosenModules.length > 0 ? options.exams.filter((e) => chosenModules.includes(e.moduleId)) : [];
  const filters: ToolbarFilter[] = [
    // "Tous les commentaires" lists comments nobody reported too
    ...(tab === "all" ? [] : [{ key: "reason", label: "Motif", options: COMMENT_REPORT_REASONS.map((r) => ({ value: r, label: COMMENT_REASON_LABELS[r] })) }]),
    { key: "level", label: "Niveau", options: options.levels },
    { key: "module", label: "Module", options: modules },
    // Exams once a module is chosen (a faculty has hundreds)
    { key: "exam", label: "Examen", options: exams },
  ].filter((f) => f.options.length > 0);

  return <TableToolbar searchLabel="Rechercher un commentaire" searchPlaceholder="Rechercher dans les commentaires…" filters={filters} />;
}
