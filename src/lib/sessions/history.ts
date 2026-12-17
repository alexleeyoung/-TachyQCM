// "Anciennes sessions" (sessions par questions): pure rules for the list. The server loads every
// QCM session of the year as light rows (search already decided in SQL), then filters, counts
// the facets, sorts and pages them here, so the list and its counts always agree.

import { plural } from "@/lib/format";
import { first, list, oneOf, type Params } from "@/lib/sessions/url";
import { kindLabel } from "@/lib/sessions/filters";
import type { RandomFn } from "@/lib/sessions/draw";
import { SESSION_NAME_MAX, truncate } from "@/lib/sessions/naming";
import type {
  CardActions,
  HistoryCombo,
  HistoryFacets,
  HistoryMix,
  HistoryMode,
  HistoryModuleRef,
  HistoryRow,
  HistorySort,
  HistoryState,
  HistoryStatus,
  HistoryTiming,
  RestartRow,
  RestartVariant,
} from "@/types/session-history";

/** Page of the list, relative to the faculty. */
export const HISTORY_PATH = "/sessions/qcm";
export const EXAM_HISTORY_PATH = "/sessions/exam";

/** List page of a mode, relative to the faculty. */
export function historyPath(mode: HistoryMode): string {
  return mode === "exam" ? EXAM_HISTORY_PATH : HISTORY_PATH;
}
/** Exam catalog with this exam ticked (EH5). */
export function examCatalogHref(examId: string, yearSlug: string): string {
  return `/sessions/new/exam?year=${encodeURIComponent(yearSlug)}&exams=${encodeURIComponent(examId)}`;
}

export const HISTORY_PAGE_SIZE = 20;
export const HISTORY_SEARCH_MAX = 80;
/** Combination chips shown before "Plus". */
export const HISTORY_COMBOS_SHOWN = 8;

export const HISTORY_STATUSES: HistoryStatus[] = ["todo", "started", "done", "locked"];
export const HISTORY_MIXES: HistoryMix[] = ["single", "mixed"];
export const HISTORY_SORTS: HistorySort[] = ["recent", "oldest", "score", "progress", "name"];

export const STATUS_LABELS: Record<HistoryStatus, string> = {
  todo: "Pas commencée",
  started: "En cours",
  done: "Terminée",
  locked: "Verrouillée",
};
/** Plural labels of the status chips. */
export const STATUS_FILTER_LABELS: Record<HistoryStatus, string> = {
  todo: "Pas commencées",
  started: "En cours",
  done: "Terminées",
  locked: "Verrouillées",
};
export const TIMING_LABELS: Record<HistoryTiming, string> = { PRACTICE: "Entraînement", EXAM: "Examen" };
export const MIX_LABELS: Record<HistoryMix, string> = { single: "Un seul module", mixed: "Mixtes" };
export const EXAM_MIX_LABELS: Record<HistoryMix, string> = { single: "Un seul examen", mixed: "Plusieurs examens" };

export function mixLabels(mode: HistoryMode): Record<HistoryMix, string> {
  return mode === "exam" ? EXAM_MIX_LABELS : MIX_LABELS;
}

/** URL value of a composition chip: exam lists say `mix=multi` (no combinations there). */
const MIX_PARAM: Record<HistoryMode, Record<HistoryMix, string>> = {
  qcm: { single: "single", mixed: "mixed" },
  exam: { single: "single", mixed: "multi" },
};

/** Several modules (QCM) or several exams (exam sessions). */
export function isMultiple(row: Pick<HistoryRow, "mode" | "modules" | "exams">): boolean {
  return (row.mode === "exam" ? row.exams.length : row.modules.length) >= 2;
}
export const SORT_LABELS: Record<HistorySort, string> = {
  recent: "Plus récentes",
  oldest: "Plus anciennes",
  score: "Score le plus bas",
  progress: "Les moins avancées",
  name: "Nom A → Z",
};

const TYPE_LABELS: Record<string, string> = { QCM: "QCM", QCS: "QCS", QROC: "QROC", CAS_CLINIQUE: "Cas clinique" };

export const EMPTY_HISTORY_STATE: HistoryState = {
  query: "",
  moduleIds: [],
  matchAll: false,
  mix: null,
  combos: [],
  statuses: [],
  sort: "recent",
  page: 1,
};

// ------------------------------------------------------------
// One session
// ------------------------------------------------------------

type StatusInput = Pick<HistoryRow, "answered" | "questionsCount" | "completedAt" | "locked">;

/** Locked wins; then finished (completed, or every question answered); then started. */
export function sessionStatus(s: StatusInput): HistoryStatus {
  if (s.locked) return "locked";
  if (s.completedAt !== null || (s.questionsCount > 0 && s.answered >= s.questionsCount)) return "done";
  return s.answered > 0 ? "started" : "todo";
}

/** Score of the answered questions; hidden before any answer and during an unfinished exam (no spoiler). */
export function sessionScore(s: Pick<HistoryRow, "answered" | "correct" | "timing" | "completedAt">): number | null {
  if (s.answered === 0) return null;
  if (s.timing === "EXAM" && s.completedAt === null) return null;
  return Math.round((Math.min(s.correct, s.answered) / s.answered) * 100);
}

/** "Cardiologie" · "Cardiologie, Pneumologie" · "Cardiologie, Pneumologie +2". */
export function moduleSummary(names: string[], shown = 2): string {
  if (names.length === 0) return "Aucun module";
  if (names.length <= shown) return names.join(", ");
  return `${names.slice(0, shown).join(", ")} +${names.length - shown}`;
}

/** "Cardiologie 2024 · P2 · Externat" · "Cardiologie 2024 · P2 · Externat +2" (chosen order). */
export function examsSummary(labels: string[]): string {
  if (labels.length === 0) return "Aucun examen";
  return labels.length === 1 ? labels[0] : `${labels[0]} +${labels.length - 1}`;
}

/** Same key whatever the order of the modules. */
export function comboKey(moduleIds: string[]): string {
  return [...new Set(moduleIds)].sort().join("+");
}

/** "Cardiologie + Pneumologie" (program order). */
export function comboLabel(modules: Pick<HistoryModuleRef, "name" | "sort">[]): string {
  return [...modules].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "fr")).map((m) => m.name).join(" + ");
}

/** "2019 → 2024 · QCM, Cas clinique · Externat"; null when no filter was set. */
export function filterSummary(s: Pick<HistoryRow, "examYearFrom" | "examYearTo" | "typeFilters" | "kindFilters">): string | null {
  const parts: string[] = [];
  const { examYearFrom: from, examYearTo: to } = s;
  if (from !== null && to !== null) parts.push(from === to ? String(from) : `${from} → ${to}`);
  else if (from !== null) parts.push(`Depuis ${from}`);
  else if (to !== null) parts.push(`Jusqu'à ${to}`);
  if (s.typeFilters.length > 0) parts.push(s.typeFilters.map((t) => TYPE_LABELS[t] ?? t).join(", "));
  if (s.kindFilters.length > 0) parts.push(s.kindFilters.map(kindLabel).join(", "));
  return parts.length > 0 ? parts.join(" · ") : null;
}

// ------------------------------------------------------------
// URL
// ------------------------------------------------------------

export interface HistoryKnown {
  moduleIds: Set<string>;
  combos: Set<string>;
}

function pageOf(value: string | string[] | undefined): number {
  const raw = first(value);
  if (!raw || !/^\d{1,5}$/.test(raw)) return 1;
  return Math.max(1, Number(raw));
}

/** Filters from the URL; unknown modules, combinations and values dropped. Exam lists have no combinations. */
export function historyStateFromParams(params: Params, known: HistoryKnown, mode: HistoryMode = "qcm"): HistoryState {
  const mixParam = first(params.mix) ?? "";
  return {
    query: (first(params.q) ?? "").slice(0, HISTORY_SEARCH_MAX),
    moduleIds: [...new Set(list(params.modules))].filter((id) => known.moduleIds.has(id)),
    matchAll: first(params.match) === "all",
    mix: HISTORY_MIXES.find((mix) => MIX_PARAM[mode][mix] === mixParam) ?? null,
    combos: mode === "exam" ? [] : [...new Set(list(params.combo))].filter((key) => known.combos.has(key)),
    statuses: oneOf(HISTORY_STATUSES, list(params.status)),
    sort: oneOf(HISTORY_SORTS, [first(params.sort) ?? ""])[0] ?? "recent",
    page: pageOf(params.page),
  };
}

/** Query string of the state (defaults left out), keeping the year. */
export function historyStateToSearch(yearSlug: string | null, state: HistoryState, mode: HistoryMode = "qcm"): string {
  const params = new URLSearchParams();
  if (yearSlug) params.set("year", yearSlug);
  const query = state.query.trim();
  if (query) params.set("q", query);
  if (state.moduleIds.length > 0) params.set("modules", state.moduleIds.join(","));
  if (state.matchAll && state.moduleIds.length > 1) params.set("match", "all");
  if (state.mix) params.set("mix", MIX_PARAM[mode][state.mix]);
  if (state.combos.length > 0 && mode === "qcm") params.set("combo", state.combos.join(","));
  if (state.statuses.length > 0) params.set("status", state.statuses.join(","));
  if (state.sort !== "recent") params.set("sort", state.sort);
  if (state.page > 1) params.set("page", String(state.page));
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function isHistoryFiltered(state: HistoryState): boolean {
  return (
    state.query.trim() !== "" ||
    state.moduleIds.length > 0 ||
    state.mix !== null ||
    state.combos.length > 0 ||
    state.statuses.length > 0
  );
}

/** Filters cleared (search included); sort kept. */
export function clearHistoryFilters(state: HistoryState): HistoryState {
  return { ...EMPTY_HISTORY_STATE, sort: state.sort };
}

// ------------------------------------------------------------
// Filtering, facets, sort, pages
// ------------------------------------------------------------

type Dimension = "modules" | "mix" | "combos" | "statuses";

function rowMatches(row: HistoryRow, state: HistoryState, skip?: Dimension): boolean {
  // `matches` was decided in SQL for the URL's search; a state without search ignores it
  if (state.query.trim() !== "" && !row.matches) return false;
  const ids = row.modules.map((m) => m.id);
  if (skip !== "modules" && state.moduleIds.length > 0) {
    const has = (id: string) => ids.includes(id);
    if (state.matchAll ? !state.moduleIds.every(has) : !state.moduleIds.some(has)) return false;
  }
  const mixed = isMultiple(row);
  if (skip !== "mix" && skip !== "combos" && state.mix !== null && mixed !== (state.mix === "mixed")) return false;
  if (skip !== "combos" && state.combos.length > 0 && !state.combos.includes(comboKey(ids))) return false;
  if (skip !== "statuses" && state.statuses.length > 0 && !state.statuses.includes(sessionStatus(row))) return false;
  return true;
}

export function filterHistory(rows: HistoryRow[], state: HistoryState): HistoryRow[] {
  return rows.filter((row) => rowMatches(row, state));
}

/** Every chip counted under the other filters and the search (one pass per dimension). */
export function computeHistoryFacets(rows: HistoryRow[], state: HistoryState): HistoryFacets {
  const byModule: Record<string, number> = {};
  for (const row of rows) {
    if (!rowMatches(row, state, "modules")) continue;
    for (const m of row.modules) byModule[m.id] = (byModule[m.id] ?? 0) + 1;
  }

  const byMix: Record<HistoryMix, number> = { single: 0, mixed: 0 };
  for (const row of rows) if (rowMatches(row, state, "combos")) byMix[isMultiple(row) ? "mixed" : "single"]++;

  const byStatus: Record<HistoryStatus, number> = { todo: 0, started: 0, done: 0, locked: 0 };
  for (const row of rows) if (rowMatches(row, state, "statuses")) byStatus[sessionStatus(row)]++;

  return { byModule, byMix, byStatus, combos: comboFacets(rows, state) };
}

/** Combinations of the mixed sessions: every one that exists, counted under the other filters, most used first. */
function comboFacets(rows: HistoryRow[], state: HistoryState): HistoryCombo[] {
  const combos = new Map<string, HistoryCombo>();
  for (const row of rows) {
    if (row.mode === "exam" || row.modules.length < 2) continue;
    const key = comboKey(row.modules.map((m) => m.id));
    const entry = combos.get(key) ?? { key, label: comboLabel(row.modules), count: 0 };
    if (rowMatches(row, state, "combos")) entry.count++;
    combos.set(key, entry);
  }
  return [...combos.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

const byRecent = (a: HistoryRow, b: HistoryRow) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);

export function sortHistory(rows: HistoryRow[], sort: HistorySort): HistoryRow[] {
  const sorted = [...rows];
  switch (sort) {
    case "oldest":
      return sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    case "name":
      return sorted.sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }) || byRecent(a, b));
    case "progress": {
      const done = (r: HistoryRow) => (r.questionsCount > 0 ? r.answered / r.questionsCount : 1);
      return sorted.sort((a, b) => done(a) - done(b) || byRecent(a, b));
    }
    case "score":
      // Sessions with a score first, lowest first; the others after, newest first
      return sorted.sort((a, b) => {
        const sa = sessionScore(a);
        const sb = sessionScore(b);
        if (sa === null || sb === null) return sa === sb ? byRecent(a, b) : sa === null ? 1 : -1;
        return sa - sb || byRecent(a, b);
      });
    default:
      return sorted.sort(byRecent);
  }
}

/** The page asked for, or the last one when it is past the end. */
export function historyPage<T>(items: T[], page: number, size = HISTORY_PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pageCount);
  return { items: items.slice((current - 1) * size, current * size), page: current, pageCount };
}

/** Page buttons: first, last, the current one and its neighbours, "gap" in between. */
export function pageNumbers(current: number, count: number): (number | "gap")[] {
  const pages = new Set([1, count, current - 1, current, current + 1].filter((p) => p >= 1 && p <= count));
  // A gap of exactly one page shows that page instead of "…"
  for (const p of [...pages]) {
    if (pages.has(p + 2) && !pages.has(p + 1)) pages.add(p + 1);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

/** Every module that appears in the sessions, program order. */
export function historyModules(rows: HistoryRow[]): HistoryModuleRef[] {
  const modules = new Map<string, HistoryModuleRef>();
  for (const row of rows) for (const m of row.modules) modules.set(m.id, m);
  return [...modules.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "fr"));
}

// ------------------------------------------------------------
// Empty results
// ------------------------------------------------------------

export interface HistoryRelax {
  label: string;
  state: HistoryState;
}

/** Up to 2 one-tap fixes when nothing matches, each removing one filter, best first. */
export function historyRelaxSuggestions(rows: HistoryRow[], state: HistoryState): HistoryRelax[] {
  const base = { ...state, page: 1 };
  const candidates: HistoryRelax[] = [];
  if (state.query.trim()) candidates.push({ label: "Effacer la recherche", state: { ...base, query: "" } });
  if (state.combos.length > 0) candidates.push({ label: "Retirer les combinaisons", state: { ...base, combos: [] } });
  const labels = mixLabels(rows[0]?.mode ?? "qcm");
  if (state.mix) candidates.push({ label: `Retirer « ${labels[state.mix]} »`, state: { ...base, mix: null, combos: [] } });
  if (state.moduleIds.length > 0) candidates.push({ label: "Retirer les modules", state: { ...base, moduleIds: [], matchAll: false } });
  if (state.statuses.length > 0) candidates.push({ label: "Retirer le statut", state: { ...base, statuses: [] } });

  return candidates
    .map((c) => ({ c, n: filterHistory(rows, c.state).length }))
    .filter(({ n }) => n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map(({ c }) => c);
}

// ------------------------------------------------------------
// Card actions (part 2): Reprendre, Nouvelle tentative, Renommer, Supprimer
// ------------------------------------------------------------

export const RESTART_LOCKED = "Année verrouillée : renouvelle ton abonnement";
export const RESTART_NOT_STARTED = "Pas encore commencée";
/** Retry chains are followed this deep at most. */
export const ATTEMPT_DEPTH_MAX = 20;

/** Which buttons work on this card, with the reason of a disabled one. Rename and delete always work. */
export function cardActions(s: Pick<HistoryRow, "answered" | "questionsCount" | "completedAt" | "locked">): CardActions {
  const status = sessionStatus(s);
  const resume: CardActions["resume"] =
    status === "locked"
      ? { kind: "renew", label: "Renouveler" }
      : status === "done"
        ? { kind: "review", label: "Revoir" }
        : status === "started"
          ? { kind: "resume", label: "Reprendre" }
          : { kind: "start", label: "Commencer" };
  if (s.locked) return { resume, restart: { enabled: false, reason: RESTART_LOCKED } };
  if (s.answered === 0) return { resume, restart: { enabled: false, reason: RESTART_NOT_STARTED } };
  return { resume, restart: { enabled: true } };
}

/** "2ème tentative"… ; null for a first session. */
export function attemptLabel(attempt: number): string | null {
  return attempt >= 2 ? `${attempt}ème tentative` : null;
}

/** Base name of a new attempt: the " (n)" dedupe suffix is dropped, then deduped again on creation. */
export function restartName(name: string): string {
  const base = name.replace(/ \(\d+\)$/, "").trim();
  return base || name;
}

/**
 * Questions of the new attempt: deleted / unpublished ones dropped; same order, or the units
 * (a standalone question or a whole clinical case, in its own order) shuffled again.
 */
export function restartQuestionIds(rows: RestartRow[], shuffle: boolean, random: RandomFn = Math.random): string[] {
  const all: { ids: string[]; picked: boolean }[] = [];
  const caseUnit = new Map<string, { ids: string[]; picked: boolean }>();
  for (const row of rows) {
    if (!row.live) continue;
    const picked = row.picked ?? true;
    if (row.clinicalCaseId) {
      const unit = caseUnit.get(row.clinicalCaseId);
      if (unit) {
        unit.ids.push(row.questionId);
        unit.picked ||= picked;
        continue;
      }
      const created = { ids: [row.questionId], picked };
      caseUnit.set(row.clinicalCaseId, created);
      all.push(created);
    } else {
      all.push({ ids: [row.questionId], picked });
    }
  }
  // A subset keeps the units with a picked question: a clinical case always comes back whole
  const units = all.filter((u) => u.picked).map((u) => u.ids);
  if (shuffle) {
    for (let i = units.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [units[i], units[j]] = [units[j], units[i]];
    }
  }
  return units.flat();
}

export const RESTART_VARIANT_SUFFIX: Record<Exclude<RestartVariant, "all">, string> = { wrong: "erreurs", flagged: "marquées" };

/** "Cardio – révision · erreurs" (deduped on creation); the full restart keeps `restartName`. */
export function restartVariantName(name: string, variant: RestartVariant): string {
  const base = restartName(name);
  if (variant === "all") return base;
  const suffix = ` · ${RESTART_VARIANT_SUFFIX[variant]}`;
  const stem = base.endsWith(suffix) ? base.slice(0, -suffix.length) : base;
  return `${truncate(stem, SESSION_NAME_MAX - suffix.length)}${suffix}`;
}

/** Text of "Refaire ces n questions" (wrong or flagged ones). */
export function restartVariantSummary(variant: Exclude<RestartVariant, "all">, count: number): string {
  const what = variant === "wrong" ? (count > 1 ? `tes ${count} questions fausses` : "ta question fausse") : count > 1 ? `tes ${count} questions marquées` : "ta question marquée";
  return `Une nouvelle session reprend ${what} (les cas cliniques restent entiers), dans le même mode. Cette session est conservée.`;
}

export const EXAM_PROGRESS_NOTE =
  "Ta progression sur ces examens dans le catalogue (En cours / score) sera recalculée sans cette session.";

/** Text of the delete confirmation; an exam session with answers adds the catalog progress line. */
export function deleteSummary(answered: number, mode: HistoryMode = "qcm"): string {
  if (answered === 0) return "Cette session n'a pas encore été commencée.";
  const answers = answered === 1 ? "La réponse" : `Les ${answered} réponses`;
  const verb = answered === 1 ? "sera supprimée. Elle ne comptera" : "seront supprimées. Elles ne compteront";
  const text = `${answers} de cette session ${verb} plus dans « Jamais vues », « Mes erreurs » et la progression des examens. Tes statistiques par cours sont conservées. Cette action est définitive.`;
  return mode === "exam" ? `${text} ${EXAM_PROGRESS_NOTE}` : text;
}

const RESTART_EXAMS_SHOWN = 3;

/** "l'examen « A »" / "les 2 mêmes examens (« A », « B »)" / "… (« A », « B », « C » +2)". */
function restartExamsText(labels: string[]): string {
  if (labels.length === 1) return `l'examen « ${labels[0]} »`;
  const shown = labels.slice(0, RESTART_EXAMS_SHOWN).map((l) => `« ${l} »`).join(", ");
  const more = labels.length > RESTART_EXAMS_SHOWN ? ` +${labels.length - RESTART_EXAMS_SHOWN}` : "";
  return `les ${labels.length} mêmes examens (${shown}${more})`;
}

/** Text of the restart confirmation; an exam session names its exams (same order, never shuffled). */
export function restartSummary(
  s: Pick<HistoryRow, "questionsCount" | "answered"> & { score: number | null; mode?: HistoryMode; exams?: { label: string }[] },
): string {
  const current = `${s.answered}/${s.questionsCount}${s.score !== null ? ` · ${s.score} %` : ""}`;
  const kept = `Ta tentative actuelle (${current}) est conservée dans tes anciennes sessions.`;
  const questions = plural(s.questionsCount, "question");
  if (s.mode === "exam" && s.exams && s.exams.length > 0) {
    return `Une nouvelle session reprend ${restartExamsText(s.exams.map((e) => e.label))}, ${questions}, dans le même ordre, et va commencer à la question 1. ${kept}`;
  }
  return `Une nouvelle session avec les mêmes ${s.questionsCount} questions va commencer à la question 1. ${kept}`;
}
