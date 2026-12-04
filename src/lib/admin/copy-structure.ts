// "Copier depuis une autre faculté…" (decision A2): plans which modules and courses of
// a source faculty year to add to a target one. Names only, in the source order; an
// existing name (accent- and case-insensitive, `nameKey`) is never overwritten, so a
// second copy adds nothing. Pure: the server computes it for the preview and again
// inside the transaction that applies it.

import { nameKey } from "@/lib/admin/courses";

export interface StructureModule {
  name: string;
  /** Course names in order. */
  courses: string[];
}

export interface TargetModule extends StructureModule {
  id: string;
}

export type ModulePlan =
  /** Not in the target: created after its modules, with all its courses. */
  | { status: "new"; name: string; courses: string[] }
  /** Already in the target: only the missing courses are added (at the end). */
  | { status: "added"; name: string; targetModuleId: string; courses: string[] }
  /** Already there with every course. */
  | { status: "nothing"; name: string; targetModuleId: string };

export interface LevelPlan {
  modules: ModulePlan[];
  newModules: number;
  newCourses: number;
}

/** Keeps the first of each name (a source should not have duplicates, but never copy one twice). */
function uniqueNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = nameKey(name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function planCopy(source: readonly StructureModule[], target: readonly TargetModule[]): LevelPlan {
  const byKey = new Map(target.map((m) => [nameKey(m.name), m]));
  const seenModules = new Set<string>();
  const modules: ModulePlan[] = [];

  for (const mod of source) {
    const key = nameKey(mod.name);
    if (seenModules.has(key)) continue;
    seenModules.add(key);

    const courses = uniqueNames(mod.courses);
    const existing = byKey.get(key);
    if (!existing) {
      modules.push({ status: "new", name: mod.name, courses });
      continue;
    }
    const have = new Set(existing.courses.map(nameKey));
    const missing = courses.filter((c) => !have.has(nameKey(c)));
    modules.push(
      missing.length > 0
        ? { status: "added", name: existing.name, targetModuleId: existing.id, courses: missing }
        : { status: "nothing", name: existing.name, targetModuleId: existing.id },
    );
  }

  return {
    modules,
    newModules: modules.filter((m) => m.status === "new").length,
    newCourses: modules.reduce((n, m) => n + (m.status === "nothing" ? 0 : m.courses.length), 0),
  };
}

/** "Cardiologie (12 cours) – nouveau", "Pneumologie – existe déjà, 3 cours ajoutés", "Néphrologie – rien à ajouter". */
export function describeModulePlan(plan: ModulePlan): string {
  const n = plan.status === "nothing" ? 0 : plan.courses.length;
  if (plan.status === "new") return `${plan.name} (${n} cours) – nouveau`;
  if (plan.status === "added") return `${plan.name} – existe déjà, ${n} cours ajouté${n > 1 ? "s" : ""}`;
  return `${plan.name} – rien à ajouter`;
}
