// Audit log (admin part 13): URL state, cursor, day separators, the French sentence of
// each row and the link to its entity. Pure: shared by the page, the services, the tests
// and the check script.

import { batchPath } from "@/lib/admin/codes";
import { userPath } from "@/lib/admin/users";
import { validDay } from "@/lib/admin/question-bank";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { banSpan, commentReasonLabel } from "@/lib/comments/moderation";
import { promoDayOf } from "@/lib/faculty/price";
import { ADMIN_ROOT, adminFacultyPath } from "@/lib/faculty/paths";
import { formatPrice, formatShortDate, formatTime } from "@/lib/format";
import { examLabel } from "@/lib/sessions/exams";
import { first, list, oneOf, type Params } from "@/lib/sessions/url";
import type { AuditActionName, AuditEntityLink, AuditNames, AuditRow } from "@/types/admin-audit";

export const AUDIT_PATH = `${ADMIN_ROOT}/audit`;
export const AUDIT_PAGE_SIZE = 50;
export const ENTITY_HISTORY_LIMIT = 10;

// ------------------------------------------------------------
// Labels
// ------------------------------------------------------------

export const AUDIT_ACTIONS = ["CREATE", "UPDATE", "DELETE", "PUBLISH"] as const satisfies readonly AuditActionName[];

export const AUDIT_ACTION_LABELS: Record<AuditActionName, string> = {
  CREATE: "Création",
  UPDATE: "Modification",
  DELETE: "Suppression",
  PUBLISH: "Publication",
};

/** Every entity type the app writes (snake_case, like the tables). */
export const AUDIT_ENTITY_TYPES = [
  "question",
  "clinical_case",
  "exam",
  "module",
  "course",
  "faculty",
  "faculty_year",
  "study_year",
  "import",
  "approval_code_batch",
  "question_report",
  "payment_proof",
  "subscription",
  "user",
  "content_request",
  "comment",
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const AUDIT_ENTITY_LABELS: Record<AuditEntityType, string> = {
  question: "Question",
  clinical_case: "Cas clinique",
  exam: "Examen",
  module: "Module",
  course: "Cours",
  faculty: "Faculté",
  faculty_year: "Année",
  study_year: "Niveau",
  import: "Import",
  approval_code_batch: "Codes",
  question_report: "Signalement",
  payment_proof: "Reçu",
  subscription: "Abonnement",
  user: "Utilisateur",
  content_request: "Demande",
  comment: "Commentaire",
};

export function entityTypeLabel(type: string): string {
  return AUDIT_ENTITY_LABELS[type as AuditEntityType] ?? type;
}

/** Filter value for rows written outside any faculty (levels, users, global actions). */
export const NO_FACULTY = "none";

// ------------------------------------------------------------
// URL state
// ------------------------------------------------------------

export interface AuditFilters {
  /** Exact entity id (pasted, or from an "Historique" card). */
  entityId: string | null;
  facultyIds: string[];
  /** Also the rows without faculty ("Toutes les facultés"). */
  noFaculty: boolean;
  actorIds: string[];
  actions: AuditActionName[];
  types: AuditEntityType[];
  /** Algiers days, both included. */
  from: string | null;
  to: string | null;
}

export interface AuditState {
  filters: AuditFilters;
  cursor: AuditCursor | null;
}

export const AUDIT_DATE_KEYS = ["from", "to"] as const;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function auditStateFromParams(params: Params): AuditState {
  const entity = (first(params.q) ?? "").trim().replace(/^#/, "");
  const faculties = list(params.faculty).filter((v) => v === NO_FACULTY || ID_PATTERN.test(v));
  const from = first(params.from) ?? "";
  const to = first(params.to) ?? "";
  return {
    filters: {
      entityId: entity && ID_PATTERN.test(entity) ? entity : null,
      facultyIds: [...new Set(faculties.filter((v) => v !== NO_FACULTY))],
      noFaculty: faculties.includes(NO_FACULTY),
      actorIds: [...new Set(list(params.actor).filter((v) => ID_PATTERN.test(v)))],
      actions: oneOf(AUDIT_ACTIONS, list(params.action)),
      types: oneOf(AUDIT_ENTITY_TYPES, list(params.type)),
      from: validDay(from) ? from : null,
      to: validDay(to) ? to : null,
    },
    cursor: parseCursor(first(params.cursor)),
  };
}

export function isAuditFiltered(filters: AuditFilters): boolean {
  return (
    filters.entityId !== null ||
    filters.facultyIds.length > 0 ||
    filters.noFaculty ||
    filters.actorIds.length > 0 ||
    filters.actions.length > 0 ||
    filters.types.length > 0 ||
    filters.from !== null ||
    filters.to !== null
  );
}

/** "Tout voir" of an "Historique" card: the log filtered on one entity. */
export function entityLogHref(types: readonly string[], id: string, facultyId?: string): string {
  const params = new URLSearchParams({ type: types.join(","), q: id });
  if (facultyId) params.set("faculty", facultyId);
  return `${AUDIT_PATH}?${params}`;
}

// ------------------------------------------------------------
// Cursor (newest first: created_at DESC, id DESC)
// ------------------------------------------------------------

export interface AuditCursor {
  createdAt: Date;
  id: string;
}

export function formatCursor(row: { createdAt: string; id: string }): string {
  return `${new Date(row.createdAt).getTime()}.${row.id}`;
}

export function parseCursor(raw: string | undefined): AuditCursor | null {
  const match = /^(\d{1,15})\.([A-Za-z0-9_-]{1,64})$/.exec(raw ?? "");
  if (!match) return null;
  const createdAt = new Date(Number(match[1]));
  return Number.isNaN(createdAt.getTime()) ? null : { createdAt, id: match[2] };
}

/** Reads one row more than the page: its presence says whether an older page exists. */
export function pageOf<T extends { createdAt: string; id: string }>(rows: T[], size: number): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, size);
  return { items, nextCursor: rows.length > size ? formatCursor(items[items.length - 1]) : null };
}

// ------------------------------------------------------------
// Day separators (Algiers time)
// ------------------------------------------------------------

const ALGIERS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The Algiers day of an instant, "2026-12-08". */
export function auditDay(iso: string): string {
  return new Date(new Date(iso).getTime() + ALGIERS_OFFSET_MS).toISOString().slice(0, 10);
}

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const WEEKDAY_YEAR_FORMAT = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Aujourd'hui", "Hier", "Mardi 1 décembre" (with the year when it isn't this year). */
export function dayLabel(day: string, now: Date): string {
  const today = auditDay(now.toISOString());
  if (day === today) return "Aujourd'hui";
  if (day === auditDay(new Date(now.getTime() - DAY_MS).toISOString())) return "Hier";
  const date = new Date(`${day}T00:00:00Z`);
  const text = (day.slice(0, 4) === today.slice(0, 4) ? WEEKDAY_FORMAT : WEEKDAY_YEAR_FORMAT).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Consecutive rows of the same day under one header. */
export function groupByDay<T extends { createdAt: string }>(rows: readonly T[]): { day: string; rows: T[] }[] {
  const groups: { day: string; rows: T[] }[] = [];
  for (const row of rows) {
    const day = auditDay(row.createdAt);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  }
  return groups;
}

// ------------------------------------------------------------
// Ids the rows point to (the server loads their labels)
// ------------------------------------------------------------

export interface AuditRefs {
  facultyYears: Set<string>;
  modules: Set<string>;
  courses: Set<string>;
  exams: Set<string>;
  questions: Set<string>;
  cases: Set<string>;
  imports: Set<string>;
  proofs: Set<string>;
  subscriptions: Set<string>;
  users: Set<string>;
}

export function emptyRefs(): AuditRefs {
  return {
    facultyYears: new Set(),
    modules: new Set(),
    courses: new Set(),
    exams: new Set(),
    questions: new Set(),
    cases: new Set(),
    imports: new Set(),
    proofs: new Set(),
    subscriptions: new Set(),
    users: new Set(),
  };
}

const ENTITY_REF: Partial<Record<string, keyof AuditRefs>> = {
  question: "questions",
  question_report: "questions",
  clinical_case: "cases",
  exam: "exams",
  module: "modules",
  course: "courses",
  faculty_year: "facultyYears",
  import: "imports",
  payment_proof: "proofs",
  subscription: "subscriptions",
  user: "users",
};

/** Keys of before / after that hold an id, and what they point to. */
export const ID_KEYS: Record<string, keyof AuditRefs> = {
  facultyYearId: "facultyYears",
  copiedFrom: "facultyYears",
  moduleId: "modules",
  courseId: "courses",
  mergedInto: "courses",
  examId: "exams",
  clinicalCaseId: "cases",
  userId: "users",
  staffAdded: "users",
  staffRemoved: "users",
  assignedTo: "users",
};

function scanIds(value: unknown, refs: AuditRefs, depth = 0): void {
  if (!isObject(value) || depth > 1) return;
  for (const [key, v] of Object.entries(value)) {
    const kind = ID_KEYS[key];
    if (kind && typeof v === "string") refs[kind].add(v);
    else if (isObject(v)) scanIds(v, refs, depth + 1);
  }
}

/** First round: the entities themselves and the ids stored in before / after. */
export function collectAuditRefs(rows: readonly Pick<AuditRow, "entityType" | "entityId" | "before" | "after">[]): AuditRefs {
  const refs = emptyRefs();
  for (const row of rows) {
    const kind = ENTITY_REF[row.entityType];
    if (kind) refs[kind].add(row.entityId);
    scanIds(row.before, refs);
    scanIds(row.after, refs);
  }
  return refs;
}

export function emptyNames(): AuditNames {
  return {
    faculties: {},
    studyYears: {},
    facultyYears: {},
    modules: {},
    courses: {},
    exams: {},
    questions: {},
    cases: {},
    imports: {},
    proofs: {},
    subscriptions: {},
    users: {},
  };
}

// ------------------------------------------------------------
// Reading before / after
// ------------------------------------------------------------

type Obj = Record<string, unknown>;

export function isObject(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const asObj = (value: unknown): Obj => (isObject(value) ? value : {});
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const onlyKeys = (o: Obj, ...keys: string[]) => Object.keys(o).length > 0 && Object.keys(o).every((k) => keys.includes(k));

function cut(text: string, max = 60): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
}

/** "30/06/2027": the last day before an exclusive end instant. */
function lastDay(iso: string): string {
  const [y, m, d] = promoDayOf(new Date(iso)).split("-");
  return `${d}/${m}/${y}`;
}

// ------------------------------------------------------------
// Labels of the things a row names
// ------------------------------------------------------------

function namer(names: AuditNames) {
  const fy = (id: string | null) => (id ? names.facultyYears[id] : undefined);
  return {
    faculty: (id: string | null) => (id && names.faculties[id]?.name) || "une faculté supprimée",
    year: (id: string | null) => {
      const y = fy(id);
      return y ? `${y.level} · ${y.facultyName}` : "une année supprimée";
    },
    yearParts: (id: string | null) => fy(id) ?? null,
    level: (id: string | null) => (id && names.studyYears[id]?.short) || "un niveau",
    module: (id: string | null) => (id && names.modules[id]?.name) || "un module supprimé",
    course: (id: string | null) => (id && names.courses[id]?.name) || "un cours supprimé",
    exam: (id: string | null) => (id && names.exams[id]?.label) || "un examen supprimé",
    user: (id: string | null) => (id && names.users[id]?.label) || "un utilisateur supprimé",
  };
}

type Namer = ReturnType<typeof namer>;

/** « Concernant l'insuffisance… » — from the database, else from the snapshot. */
function questionLabel(row: AuditRow, names: AuditNames, id = row.entityId): string {
  const known = names.questions[id]?.excerpt;
  const text = known ?? str(asObj(row.after).statement) ?? str(asObj(row.before).statement);
  return text ? `la question « ${cut(text)} »` : "une question";
}

function questionExam(row: AuditRow, names: AuditNames, n: Namer): string | null {
  const examId = str(asObj(row.after).examId) ?? str(asObj(row.before).examId) ?? names.questions[row.entityId]?.examId ?? null;
  return examId ? n.exam(examId) : null;
}

const sameOptions = (a: unknown, b: unknown) => JSON.stringify(correctLabels(a)) === JSON.stringify(correctLabels(b));

function correctLabels(options: unknown): string[] {
  if (!Array.isArray(options)) return [];
  return options.filter((o) => isObject(o) && o.isCorrect === true).map((o) => String((o as Obj).label));
}

// ------------------------------------------------------------
// The sentence ("a publié la question « … »"), after the actor's name
// ------------------------------------------------------------

type Summarizer = (row: AuditRow, names: AuditNames, n: Namer, b: Obj, a: Obj) => string;

const summarizeQuestion: Summarizer = (row, names, n, b, a) => {
  const q = questionLabel(row, names);
  const exam = questionExam(row, names, n);
  const inExam = exam ? ` (${exam})` : "";
  switch (row.action) {
    case "CREATE":
      return `a créé ${q}${a.clinicalCaseId ? " dans un cas clinique" : ""}${inExam}`;
    case "PUBLISH":
      return `a publié ${q}${inExam}`;
    case "DELETE":
      return b.importId ? `a supprimé ${q} en annulant un import` : `a supprimé ${q}${inExam}`;
  }
  if (a.suspectChecked === true) return `a vérifié la correction de ${q}`;
  if ("reviewNote" in a && a.reviewNote) return `a renvoyé ${q} à son auteur`;
  if (a.readyForReview === true) return `a envoyé ${q} en relecture`;
  if (b.deleted === true && a.deleted === false) return `a restauré ${q}`;
  if (onlyKeys(a, "courseId")) return `a changé le cours de ${q} : ${n.course(str(b.courseId))} → ${n.course(str(a.courseId))}`;
  if (onlyKeys(a, "position", "clinicalCaseId")) {
    if (b.clinicalCaseId !== a.clinicalCaseId) return a.clinicalCaseId ? `a mis ${q} dans un cas clinique` : `a sorti ${q} de son cas clinique`;
    return `a déplacé ${q} (position ${num(b.position) ?? "?"} → ${num(a.position) ?? "?"})`;
  }
  if (onlyKeys(a, "status") && a.status === "DRAFT") return `a repassé ${q} en brouillon`;
  const correction = "options" in a && "options" in b && !sameOptions(a.options, b.options) ? " (correction changée)" : "";
  return `a modifié ${q}${correction}`;
};

const summarizeCase: Summarizer = (row, names, n, b, a) => {
  const examId = str(a.examId) ?? str(b.examId) ?? names.cases[row.entityId]?.examId ?? null;
  const exam = examId ? n.exam(examId) : "un examen";
  switch (row.action) {
    case "CREATE":
      return `a créé un cas clinique dans ${exam}`;
    case "DELETE":
      return b.importId ? `a supprimé un cas clinique de ${exam} en annulant un import` : `a supprimé un cas clinique de ${exam}`;
  }
  if (b.deleted === true && a.deleted === false) return `a restauré un cas clinique de ${exam}`;
  if (onlyKeys(a, "position")) return `a déplacé un cas clinique de ${exam} (position ${num(b.position) ?? "?"} → ${num(a.position) ?? "?"})`;
  return `a modifié un cas clinique de ${exam}`;
};

/** From the database, else rebuilt from the snapshot (module + year + period). */
function examName(row: AuditRow, names: AuditNames, b: Obj, a: Obj): string {
  const known = names.exams[row.entityId]?.label;
  if (known) return known;
  const s = row.action === "DELETE" ? b : a;
  const examYear = num(s.examYear);
  if (examYear === null || !str(s.period) || !str(s.kind)) return "un examen";
  const moduleId = str(s.moduleId);
  const moduleName = moduleId ? names.modules[moduleId]?.name : undefined;
  return examLabel({ examYear, period: str(s.period)!, kind: str(s.kind)!, moduleName });
}

const summarizeExam: Summarizer = (row, names, n, b, a) => {
  const exam = `l'examen ${examName(row, names, b, a)}`;
  if (row.action === "CREATE") return `a créé ${exam}`;
  if (row.action === "DELETE") return `a supprimé ${exam}`;
  // Workspace part 5: assignments
  if ("assignedTo" in a) return a.assignedTo ? `a attribué ${exam} à ${n.user(str(a.assignedTo))}` : `a retiré l'attribution de ${exam}`;
  if ("assignmentDone" in a) return a.assignmentDone === true ? `a marqué ${exam} comme terminé` : `a rouvert la saisie de ${exam}`;
  return `a modifié ${exam}`;
};

const summarizeRequest: Summarizer = (row, names, n, _b, a) => {
  if (row.action === "CREATE") {
    if (a.kind === "COURSE") return `a demandé le cours « ${cut(str(a.courseName) ?? "?")} » (${n.module(str(a.moduleId))})`;
    const examYear = num(a.examYear);
    const what =
      examYear !== null && str(a.period) && str(a.examKind)
        ? examLabel({ examYear, period: str(a.period)!, kind: str(a.examKind)!, moduleName: names.modules[str(a.moduleId) ?? ""]?.name })
        : "un examen";
    return `a demandé l'examen ${what}`;
  }
  const label = str(a.label) ?? "une demande";
  if (a.status === "REJECTED") return `a refusé la demande ${label}`;
  return `a traité la demande ${label}`;
};

function renamed(kind: string, b: Obj, a: Obj): string | null {
  return str(b.name) && str(a.name) && b.name !== a.name ? `a renommé ${kind} ${b.name} → ${a.name}` : null;
}

const summarizeModule: Summarizer = (row, names, n, b, a) => {
  const name = str(a.name) ?? str(b.name) ?? names.modules[row.entityId]?.name ?? "supprimé";
  const yearId = str(a.facultyYearId) ?? str(b.facultyYearId) ?? names.modules[row.entityId]?.facultyYearId ?? null;
  const level = yearId ? ` (${n.year(yearId)})` : "";
  if (row.action === "CREATE") return `a créé le module ${name}${level}`;
  if (row.action === "DELETE") return `a supprimé le module ${name}${level}`;
  if (onlyKeys(a, "sortOrder")) return `a déplacé le module ${name} dans la liste`;
  return renamed("le module", b, a) ?? `a modifié le module ${name}`;
};

const summarizeCourse: Summarizer = (row, names, n, b, a) => {
  const name = str(a.name) ?? str(b.name) ?? names.courses[row.entityId]?.name ?? "supprimé";
  if (row.action === "CREATE") return `a ajouté le cours ${name} à ${n.module(str(a.moduleId))}`;
  if (row.action === "DELETE") return `a supprimé le cours ${name}`;
  if (str(a.mergedInto)) {
    const moved = num(asObj(a.moved).questions) ?? 0;
    return `a fusionné le cours ${name} dans ${n.course(str(a.mergedInto))} (${count(moved, "question déplacée", "questions déplacées")})`;
  }
  if (str(a.moduleId) && a.moduleId !== b.moduleId) return `a déplacé le cours ${name} vers ${n.module(str(a.moduleId))}`;
  if (onlyKeys(a, "sortOrder")) return `a déplacé le cours ${name} dans la liste`;
  return renamed("le cours", b, a) ?? `a modifié le cours ${name}`;
};

const summarizeFaculty: Summarizer = (row, names, n, b, a) => {
  const name = str(a.name) ?? str(b.name) ?? n.faculty(row.entityId);
  if (row.action === "CREATE") return `a créé la faculté ${name}`;
  if (row.action === "DELETE") return `a supprimé la faculté ${name}`;
  if (onlyKeys(a, "isActive")) return a.isActive ? `a affiché ${name}` : `a masqué ${name}`;
  if (onlyKeys(a, "emblemKey")) return a.emblemKey ? `a changé l'emblème de ${name}` : `a retiré l'emblème de ${name}`;
  if (str(a.staffAdded)) return `a ajouté ${n.user(str(a.staffAdded))} à l'équipe de ${name}`;
  if (str(b.staffRemoved)) return `a retiré ${n.user(str(b.staffRemoved))} de l'équipe de ${name}`;
  const notified = num(a.interestsNotified);
  if (notified !== null) return `a prévenu ${count(notified, "personne", "personnes")} de l'ouverture de ${name}`;
  if (onlyKeys(a, "sortOrder")) return `a déplacé ${name} dans la liste des facultés`;
  return renamed("la faculté", b, a) ?? `a modifié la faculté ${name}`;
};

function priceChanges(label: string, b: Obj, a: Obj): string[] {
  const parts: string[] = [];
  const before = num(b.priceDzd);
  const after = num(a.priceDzd);
  if (after !== null && before !== null && before !== after) {
    parts.push(`a changé le prix de ${label} : ${formatPrice(before)} → ${formatPrice(after)}`);
  }
  const promoChanged = "promoPriceDzd" in a && (a.promoPriceDzd !== b.promoPriceDzd || a.promoEndsAt !== b.promoEndsAt);
  if (promoChanged) {
    const promo = num(a.promoPriceDzd);
    const end = str(a.promoEndsAt);
    parts.push(
      promo !== null
        ? `${parts.length > 0 ? "" : "a mis le "}prix de lancement ${label} : ${formatPrice(promo)}${end ? ` jusqu'au ${lastDay(end)}` : ""}`
        : `a retiré le prix de lancement de ${label}`,
    );
  }
  if ("isActive" in a && a.isActive !== b.isActive) parts.push(a.isActive ? `a affiché ${label}` : `a masqué ${label}`);
  return parts;
}

const summarizeFacultyYear: Summarizer = (row, names, n, b, a) => {
  const known = n.yearParts(row.entityId);
  const s = row.action === "DELETE" ? b : a;
  const level = known?.level ?? n.level(str(s.studyYearId));
  const faculty = known?.facultyName ?? n.faculty(str(s.facultyId) ?? row.facultyId);
  const label = `${level} · ${faculty}`;
  if (row.action === "CREATE") return `a ouvert ${level} à ${faculty}`;
  if (row.action === "DELETE") return `a fermé ${level} à ${faculty}`;
  if (str(a.copiedFrom)) {
    const source = n.yearParts(str(a.copiedFrom))?.facultyName ?? (str(a.sourceFacultyId) ? n.faculty(str(a.sourceFacultyId)) : "une autre faculté");
    const modules = count(num(a.modules) ?? 0, "module", "modules");
    const courses = count(num(a.courses) ?? 0, "cours", "cours");
    return `a copié ${modules} et ${courses} de ${source} vers ${label}`;
  }
  const parts = priceChanges(label, b, a);
  return parts.length > 0 ? parts.join(" · ") : `a modifié ${label}`;
};

const summarizeStudyYear: Summarizer = (row, names, _n, b, a) => {
  const name = str(a.name) ?? str(b.name) ?? names.studyYears[row.entityId]?.name ?? "un niveau";
  if (onlyKeys(a, "sortOrder")) return `a déplacé le niveau ${name} dans la liste`;
  if (str(a.slug) && a.slug !== b.slug && a.name === b.name) return `a changé le slug du niveau ${name} : ${b.slug} → ${a.slug}`;
  return renamed("le niveau", b, a) ?? `a modifié le niveau ${name}`;
};

const summarizeImport: Summarizer = (row, names, n, _b, a) => {
  if (row.action === "CREATE") {
    const questions = count(num(a.questions) ?? 0, "question", "questions");
    const cases = num(a.cases) ? ` et ${count(num(a.cases) ?? 0, "cas clinique", "cas cliniques")}` : "";
    const file = str(a.fileName) ? ` (${a.fileName})` : "";
    const published = a.published === true ? `, ${(num(a.questions) ?? 0) > 1 ? "publiées" : "publiée"} directement` : "";
    return `a importé ${questions}${cases} dans ${n.exam(str(a.examId))}${file}${published}`;
  }
  const imported = names.imports[row.entityId];
  const removed = count(num(a.questions) ?? 0, "question supprimée", "questions supprimées");
  return `a annulé l'import${imported ? ` ${imported.fileName}` : ""} (${removed})`;
};

const summarizeCodes: Summarizer = (row, _names, n, _b, a) => {
  const batch = row.entityId === "-" ? "des codes sans lot" : `du lot « ${row.entityId} »`;
  const codes = (k: number) => count(k, "code", "codes");
  if (row.action === "CREATE") {
    const label = row.entityId === "-" ? "" : ` « ${row.entityId} »`;
    const year = str(a.facultyYearId) ? ` (${n.year(str(a.facultyYearId))})` : "";
    return `a généré ${codes(num(a.count) ?? 0)}${label}${year}`;
  }
  if (str(a.revokedAt)) return `a révoqué ${codes(num(a.count) ?? 0)} ${batch}`;
  if (str(a.extendedTo)) return `a prolongé ${codes(num(a.count) ?? 0)} ${batch} jusqu'au ${lastDay(str(a.extendedTo)!)}`;
  return `a modifié les codes ${batch}`;
};

const summarizeReport: Summarizer = (row, names, _n, _b, a) => {
  const q = questionLabel(row, names);
  const k = num(a.count) ?? 0;
  if (a.status === "FIXED") return `a marqué ${count(k, "signalement corrigé", "signalements corrigés")} sur ${q}`;
  if (a.status === "REJECTED") return `a rejeté ${count(k, "signalement", "signalements")} sur ${q}`;
  if (a.escalated === true) return `a demandé l'avis d'un admin sur les signalements de ${q}`;
  return `a traité les signalements de ${q}`;
};

const summarizeProof: Summarizer = (row, names, n, _b, a) => {
  const proof = names.proofs[row.entityId];
  const who = n.user(proof?.userId ?? null);
  const year = proof ? ` (${n.year(proof.facultyYearId)})` : "";
  if (a.status === "APPROVED") return `a approuvé le reçu de ${who}${year}`;
  if (a.status === "REJECTED") return `a refusé le reçu de ${who}${year}`;
  return `a modifié le reçu de ${who}${year}`;
};

const summarizeSubscription: Summarizer = (row, names, n, b, a) => {
  const sub = names.subscriptions[row.entityId];
  const who = n.user(str(a.userId) ?? sub?.userId ?? null);
  const yearId = str(a.facultyYearId) ?? str(b.facultyYearId) ?? sub?.facultyYearId ?? null;
  const trial = a.source === "TRIAL";
  if (row.action === "CREATE") {
    const end = str(a.expiresAt);
    // Free trial: the actor is the student themself
    if (trial) return `a commencé un essai gratuit de ${n.year(yearId)}${end ? ` (jusqu'au ${formatShortDate(end)} ${formatTime(end)})` : ""}`;
    return `a offert ${n.year(yearId)} à ${who}${end ? ` jusqu'au ${formatShortDate(end)}` : ""}`;
  }
  if (a.ended === true && trial) {
    const reason = str(a.reason);
    return `a terminé l'essai gratuit ${n.year(yearId)} de ${who}${reason ? ` « ${cut(reason, 80)} »` : ""}`;
  }
  const to = asObj(a.transferredTo);
  if (str(to.facultyYearId)) {
    const days = num(to.daysKept);
    return `a transféré l'abonnement de ${who} : ${n.year(yearId)} → ${n.year(str(to.facultyYearId))}${days !== null ? ` (${count(days, "jour gardé", "jours gardés")})` : ""}`;
  }
  if (a.ended === true) return `a terminé l'abonnement ${n.year(yearId)} de ${who}`;
  return `a modifié l'abonnement ${n.year(yearId)} de ${who}`;
};

function roleLabel(value: unknown): string {
  return ROLE_LABELS[value as Role] ?? String(value);
}

const summarizeUser: Summarizer = (row, _names, n, b, a) => {
  if (row.action === "DELETE" && b.self === true) return `a supprimé son compte ${str(b.email) ?? ""}`.trimEnd();
  if (row.action === "DELETE") return `a supprimé le compte ${str(b.email) ?? "d'un utilisateur"}`;
  const who = n.user(row.entityId);
  if (a.profileModeration === "photo") return `a retiré la photo de profil de ${who}`;
  if (a.profileModeration === "name") return `a réinitialisé le nom de ${who}`;
  if (a.profileModeration === "bio") return `a effacé la bio de ${who}`;
  if (a.profileModeration === "keep") return `a gardé le profil signalé de ${who}`;
  if ("activeSession" in a) return `a déconnecté ${who}`;
  if ("role" in a && a.role !== b.role) return `a changé le rôle de ${who} : ${roleLabel(b.role)} → ${roleLabel(a.role)}`;
  if ("facultyIds" in a) return `a changé les facultés de ${who}`;
  return `a modifié le compte de ${who}`;
};

/** Comments part 2: moderation decisions (the comment's author is `userId`). */
const summarizeComment: Summarizer = (_row, _names, n, b, a) => {
  const who = n.user(str(a.userId) ?? str(b.userId));
  const text = str(b.comment);
  const quoted = text ? ` « ${cut(text, 50)} »` : "";
  const alerts = num(a.alerts) ?? 0;
  const closed = alerts > 0 ? ` (${count(alerts, "signalement", "signalements")})` : "";
  switch (a.moderation) {
    case "kept":
      return `a gardé le commentaire${quoted} de ${who}${closed}`;
    case "hidden":
      return `a masqué le commentaire${quoted} de ${who} : ${commentReasonLabel(str(a.reason)).toLowerCase()}`;
    case "deleted":
      return `a supprimé le commentaire${quoted} de ${who} : ${commentReasonLabel(str(a.reason)).toLowerCase()}`;
    case "banned":
      return `a banni ${who} des commentaires ${str(a.bannedUntil) ? banSpan(str(a.bannedUntil)!) : ""}`.trimEnd();
    case "unbanned":
      return `a levé le bannissement des commentaires de ${who}`;
    case "pinned":
      return `a épinglé le commentaire${quoted} de ${who}`;
    case "unpinned":
      return `a désépinglé le commentaire${quoted} de ${who}`;
    default:
      return `a modéré un commentaire de ${who}`;
  }
};

const SUMMARIZERS: Record<AuditEntityType, Summarizer> = {
  question: summarizeQuestion,
  clinical_case: summarizeCase,
  exam: summarizeExam,
  module: summarizeModule,
  course: summarizeCourse,
  faculty: summarizeFaculty,
  faculty_year: summarizeFacultyYear,
  study_year: summarizeStudyYear,
  import: summarizeImport,
  approval_code_batch: summarizeCodes,
  question_report: summarizeReport,
  payment_proof: summarizeProof,
  subscription: summarizeSubscription,
  user: summarizeUser,
  content_request: summarizeRequest,
  comment: summarizeComment,
};

const ACTION_VERBS: Record<AuditActionName, string> = {
  CREATE: "a créé",
  UPDATE: "a modifié",
  DELETE: "a supprimé",
  PUBLISH: "a publié",
};

/** The French sentence of a row, after the actor's name. Unknown types get a generic one. */
export function summarizeAudit(row: AuditRow, names: AuditNames): string {
  const summarizer = SUMMARIZERS[row.entityType as AuditEntityType];
  if (!summarizer) return `${ACTION_VERBS[row.action]} ${entityTypeLabel(row.entityType).toLowerCase()} ${row.entityId}`;
  return elide(summarizer(row, names, namer(names), asObj(row.before), asObj(row.after)));
}

/** "de un examen supprimé" → "d'un examen supprimé" (fallback names start with un / une). */
function elide(sentence: string): string {
  return sentence.replace(/\bde (une?) /g, "d'$1 ");
}

// ------------------------------------------------------------
// Link to the entity, when it still exists
// ------------------------------------------------------------

/** The faculty slug of a row: its own, else its exam's. */
function slugOf(row: AuditRow, names: AuditNames): string | null {
  const ownFaculty = row.facultyId ? names.faculties[row.facultyId] : undefined;
  if (ownFaculty) return ownFaculty.deleted ? null : ownFaculty.slug;
  const examId = names.questions[row.entityId]?.examId ?? names.cases[row.entityId]?.examId ?? (row.entityType === "exam" ? row.entityId : null);
  const facultyId = examId ? names.exams[examId]?.facultyId : undefined;
  return facultyId ? (names.faculties[facultyId]?.slug ?? null) : null;
}

/** Known and still in the database (not only read back from audit rows). */
const live = (entry: { deleted?: boolean } | undefined) => entry !== undefined && entry.deleted !== true;

export function auditEntityLink(row: AuditRow, names: AuditNames): AuditEntityLink | null {
  const id = row.entityId;
  const slug = slugOf(row, names);
  const inFaculty = (path: string, label: string) => (slug ? { href: adminFacultyPath(slug, path), label } : null);
  switch (row.entityType) {
    case "question": {
      const q = names.questions[id];
      if (!q) return null;
      return q.deleted ? inFaculty("/questions?tab=trash", "Voir la corbeille") : inFaculty(`/questions/${id}`, "Ouvrir la question");
    }
    case "question_report":
      return names.questions[id] ? inFaculty(`/reports?id=${encodeURIComponent(id)}`, "Ouvrir les signalements") : null;
    case "clinical_case":
      return names.cases[id] && !names.cases[id].deleted ? inFaculty(`/cases/${id}`, "Ouvrir le cas clinique") : null;
    case "exam":
      return names.exams[id] ? inFaculty(`/exams/${id}`, "Ouvrir l'examen") : null;
    case "module":
    case "course":
      return live(row.entityType === "module" ? names.modules[id] : names.courses[id]) ? inFaculty("/structure?tab=modules", "Ouvrir la structure") : null;
    case "faculty_year":
      return live(names.facultyYears[id]) ? inFaculty("/structure", "Ouvrir les années") : null;
    case "import":
      return names.imports[id] ? inFaculty("/import", "Voir les imports") : null;
    case "approval_code_batch":
      return slug ? { href: batchPath(slug, id === "-" ? null : id), label: "Ouvrir le lot" } : null;
    case "faculty":
      return live(names.faculties[id]) ? { href: `${ADMIN_ROOT}/faculties/${id}`, label: "Ouvrir la faculté" } : null;
    case "study_year":
      return names.studyYears[id] ? { href: `${ADMIN_ROOT}/faculties?tab=levels`, label: "Voir les niveaux" } : null;
    case "payment_proof":
      return names.proofs[id] ? { href: `${ADMIN_ROOT}/payments?tab=history`, label: "Voir l'historique des paiements" } : null;
    case "subscription": {
      const userId = str(asObj(row.after).userId) ?? names.subscriptions[id]?.userId ?? null;
      return userId && names.users[userId] ? { href: userPath(userId), label: "Ouvrir l'utilisateur" } : null;
    }
    case "user":
      return names.users[id] ? { href: userPath(id), label: "Ouvrir l'utilisateur" } : null;
    case "comment": {
      // A decided comment is in "Traités"; a ban alone leaves it where it was ("Tous")
      const banOnly = ["banned", "unbanned", "pinned", "unpinned"].includes(String(asObj(row.after).moderation));
      return inFaculty(`/comments?tab=${banOnly ? "all" : "handled"}&id=${encodeURIComponent(id)}`, "Ouvrir le commentaire");
    }
  }
  return null;
}
