// Shapes the one-query rows of `/admin` into faculty cards. Pure.

import { levelsSummary } from "@/lib/faculty/labels";
import type { FacultyCard, FacultyCardLevel, FacultyCardRow, FacultyCardsData } from "@/types/admin-faculties";

/** The levels column: a JSON array, parsed or not depending on the driver. Anything else counts as none. */
export function parseCardLevels(raw: unknown): FacultyCardLevel[] {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? (value as FacultyCardLevel[]) : [];
}

const n = (value: unknown) => Number(value ?? 0) || 0;

export function shapeFacultyCards(rows: readonly FacultyCardRow[]): FacultyCardsData {
  const cards = [...rows]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "fr"))
    .map((row): FacultyCard => {
      const levels = parseCardLevels(row.levels);
      const open = levels.filter((l) => l.isActive);
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        fullName: row.fullName,
        code: row.code,
        color: row.color,
        emblemKey: row.emblemKey,
        isActive: row.isActive,
        levelsLabel: levelsSummary(open),
        hiddenLevels: levels.length - open.length,
        published: n(row.published),
        drafts: n(row.drafts),
        activeSubscribers: n(row.activeSubscribers),
        pendingReceipts: n(row.pendingReceipts),
        interested: open.length === 0 ? n(row.interested) : null,
        openReports: n(row.openReports),
        wrongAnswerReports: n(row.wrongAnswerReports),
      };
    });
  return { cards, pendingReceipts: cards.reduce((sum, c) => sum + c.pendingReceipts, 0) };
}
