import { POOL_LABELS, type QuestionFilters } from "@/lib/sessions/filters";

export const SESSION_NAME_MAX = 80;

export interface NamingModule {
  name: string;
  courses: { id: string; name: string }[];
}

function moduleLabel(modules: NamingModule[], selected: Set<string>): string {
  const touched = modules.filter((m) => m.courses.some((c) => selected.has(c.id)));
  if (touched.length === 0) return "Nouvelle session";
  if (touched.length === 2) return `${touched[0].name} + ${touched[1].name}`;
  if (touched.length > 2) return `${touched[0].name} + ${touched.length - 1} modules`;

  const [mod] = touched;
  const picked = mod.courses.filter((c) => selected.has(c.id));
  if (picked.length === mod.courses.length && picked.length > 1) return `${mod.name} · Tout le module`;
  if (picked.length === 1) return `${mod.name} · ${picked[0].name}`;
  return `${mod.name} · ${picked[0].name} + ${picked.length - 1} cours`;
}

/** Name used when the student leaves the field empty (shown live as the placeholder). */
export function buildSessionName(modules: NamingModule[], filters: QuestionFilters): string {
  let name = moduleLabel(modules, new Set(filters.courseIds));
  if (filters.pool !== "ALL") name = `${POOL_LABELS[filters.pool]} · ${name}`;

  const { yearFrom: from, yearTo: to } = filters;
  if (from !== null && to !== null) name += from === to ? ` · ${from}` : ` · ${from}–${to}`;
  else if (from !== null) name += ` · depuis ${from}`;
  else if (to !== null) name += ` · jusqu'à ${to}`;

  return truncate(name, SESSION_NAME_MAX);
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Adds " (2)", " (3)"… when the student already has a session with that name. */
export function dedupeName(base: string, existing: string[]): string {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const candidate = truncate(base, SESSION_NAME_MAX - suffix.length) + suffix;
    if (!taken.has(candidate)) return candidate;
  }
}
