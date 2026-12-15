// French labels around a faculty name. Pure.

/** "d'Alger", "d'Oran", "de Constantine": the elided "de" before a vowel or a mute h. */
export function deName(name: string): string {
  return /^[aeiouyhàâéèêëîïôöûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

const LEVEL_SHORT: Record<string, string> = {
  "1a": "1A",
  "2a": "2A",
  "3a": "3A",
  "4a": "4A",
  "5a": "5A",
  "6a": "6A",
};

/** "3A" for a numbered year, the full name otherwise ("Résidanat"). */
export function levelShort(level: { slug: string; name: string }): string {
  return LEVEL_SHORT[level.slug] ?? level.name;
}

/**
 * Open levels in one line: consecutive years become a range, Résidanat comes last.
 * ["1a" … "6a", "residanat"] → "1A → 6A + Résidanat"; ["3a", "residanat"] → "3A + Résidanat".
 */
export function levelsSummary(levels: { slug: string; name: string; unlocksAllYears: boolean }[]): string {
  const years = levels.filter((l) => !l.unlocksAllYears && LEVEL_SHORT[l.slug]).map((l) => Number(l.slug[0]));
  const others = levels.filter((l) => l.unlocksAllYears || !LEVEL_SHORT[l.slug]).map((l) => l.name);
  const runs: string[] = [];
  let start: number | null = null;
  years.forEach((y, i) => {
    start ??= y;
    if (years[i + 1] !== y + 1) {
      runs.push(start === y ? `${y}A` : y - start === 1 ? `${start}A, ${y}A` : `${start}A → ${y}A`);
      start = null;
    }
  });
  return [runs.join(", "), ...others].filter(Boolean).join(" + ");
}

/** "via Alger": where a visited year's access comes from (cross-faculty part 2). */
export function visitLabel(facultyName: string): string {
  return `via ${facultyName}`;
}

/** "Inclus avec ton abonnement 3ème année · Alger": an offer the student already has through a visit. */
export function includedLabel(levelName: string, facultyName: string): string {
  return `Inclus avec ton abonnement ${levelName} · ${facultyName}`;
}

/** "Visiteur · Oran": a comment author from another faculty (Oran = their home faculty). */
export function visitorLabel(homeFacultyName: string): string {
  return `Visiteur · ${homeFacultyName}`;
}

/** The picker shows a search box from this many faculties. */
export const PICKER_SEARCH_FROM = 9;

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Picker search: every word must appear in the name, full name or code (accent- and case-insensitive). */
export function filterFaculties<T extends { name: string; fullName: string; code: string }>(faculties: T[], query: string): T[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return faculties;
  return faculties.filter((f) => {
    const text = normalize(`${f.name} ${f.fullName} ${f.code}`);
    return words.every((w) => text.includes(w));
  });
}

/** "2017–2025", "2024", or null when no exam year is known. */
export function yearRange(from: number | null, to: number | null): string | null {
  if (from === null || to === null) return null;
  return from === to ? String(from) : `${from}–${to}`;
}
