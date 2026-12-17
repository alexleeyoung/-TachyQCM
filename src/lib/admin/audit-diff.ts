// Before / after of an audit row (admin part 13): which fields changed, how to show their
// values in French, and a word-level diff for long texts (a small LCS, no dependency).

import { isObject } from "@/lib/admin/audit";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { formatDateTime, formatPrice } from "@/lib/format";
import { periodLabel } from "@/lib/sessions/exams";
import { kindLabel } from "@/lib/sessions/filters";
import type { AuditNames } from "@/types/admin-audit";

export type DiffStatus = "added" | "removed" | "changed" | "same";

export interface DiffRow {
  key: string;
  label: string;
  status: DiffStatus;
  before: unknown;
  after: unknown;
}

/** Equal as JSON, whatever the key order. */
function sameValue(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b);
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * Every field of before and after, in their order (before's keys first). A field only in
 * after is "added" (a creation adds them all), only in before "removed" (a deletion).
 */
export function diffObjects(before: unknown, after: unknown): DiffRow[] {
  const b = isObject(before) ? before : {};
  const a = isObject(after) ? after : {};
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return keys.map((key) => {
    const inBefore = key in b && b[key] !== undefined;
    const inAfter = key in a && a[key] !== undefined;
    const status: DiffStatus = !inBefore ? "added" : !inAfter ? "removed" : sameValue(b[key], a[key]) ? "same" : "changed";
    return { key, label: fieldLabel(key), status, before: b[key], after: a[key] };
  });
}

export function changedRows(rows: readonly DiffRow[]): DiffRow[] {
  return rows.filter((r) => r.status !== "same");
}

// ------------------------------------------------------------
// Labels and values
// ------------------------------------------------------------

const FIELD_LABELS: Record<string, string> = {
  statement: "Énoncé",
  explanation: "Explication",
  answerText: "Réponse modèle",
  options: "Options",
  type: "Type",
  courseId: "Cours",
  examId: "Examen",
  clinicalCaseId: "Cas clinique",
  status: "Statut",
  position: "Position",
  imageUrl: "Image",
  imageAlt: "Texte de l'image",
  deleted: "Supprimée",
  reviewNote: "Commentaire de relecture",
  readyForReview: "Envoyée en relecture",
  suspectChecked: "Correction vérifiée",
  importId: "Import",
  name: "Nom",
  fullName: "Nom complet",
  slug: "Slug",
  code: "Code",
  color: "Couleur",
  emblemKey: "Emblème",
  isActive: "Visible",
  sortOrder: "Ordre",
  priceDzd: "Prix",
  promoPriceDzd: "Prix de lancement",
  promoEndsAt: "Fin du prix de lancement",
  facultyId: "Faculté",
  facultyYearId: "Année",
  studyYearId: "Niveau",
  moduleId: "Module",
  kind: "Type d'examen",
  examYear: "Année d'examen",
  period: "Période",
  isFreeSample: "Échantillon gratuit",
  unlocksAllYears: "Débloque toutes les années",
  years: "Années",
  staffAdded: "Ajouté à l'équipe",
  staffRemoved: "Retiré de l'équipe",
  interestsNotified: "Personnes prévenues",
  copiedFrom: "Copié depuis",
  sourceFacultyId: "Faculté source",
  modules: "Modules",
  courses: "Cours",
  mergedInto: "Fusionné dans",
  moved: "Déplacés",
  label: "Lot",
  count: "Nombre",
  validUntil: "Valable jusqu'au",
  revokedAt: "Révoqués le",
  extendedTo: "Prolongés jusqu'au",
  fileName: "Fichier",
  questions: "Questions",
  cases: "Cas cliniques",
  skipped: "Lignes ignorées",
  published: "Publiées",
  questionIds: "Questions créées",
  caseIds: "Cas créés",
  undoneAt: "Annulé le",
  reportIds: "Signalements",
  note: "Note",
  reason: "Raison",
  share: "Part",
  total: "Réponses",
  subscriptionExpiresAt: "Abonnement jusqu'au",
  userId: "Utilisateur",
  source: "Origine",
  length: "Durée",
  startsAt: "Début",
  expiresAt: "Fin",
  ended: "Terminé",
  transferredTo: "Transféré vers",
  daysKept: "Jours gardés",
  subscriptionId: "Abonnement",
  role: "Rôle",
  facultyIds: "Facultés",
  email: "Email",
  activeSession: "Session active",
  since: "Depuis",
};

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key;
}

const ENUM_LABELS: Record<string, string> = {
  PUBLISHED: "Publiée",
  DRAFT: "Brouillon",
  OPEN: "Ouvert",
  FIXED: "Corrigé",
  REJECTED: "Rejeté",
  PENDING: "En attente",
  APPROVED: "Approuvé",
  CAS_CLINIQUE: "Cas clinique",
  ADMIN_GRANT: "Offert par un admin",
  CODE: "Code",
  PAYMENT: "Paiement en ligne",
  RECEIPT: "Reçu",
  TRIAL: "Essai gratuit",
};

const GRANT_LENGTH_LABELS: Record<string, string> = { year: "1 an", month: "1 mois", until: "Jusqu'à une date" };

const ISO_DATE =/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const PRICE_KEYS = new Set(["priceDzd", "promoPriceDzd", "amountDzd"]);

/** An id field shown as what it names ("Bronchiolite"), with the id kept when it is gone. */
function idLabel(key: string, id: string, names: AuditNames): string | null {
  switch (key) {
    case "facultyId":
    case "sourceFacultyId":
      return names.faculties[id]?.name ?? null;
    case "studyYearId":
      return names.studyYears[id]?.name ?? null;
    case "facultyYearId":
    case "copiedFrom": {
      const y = names.facultyYears[id];
      return y ? `${y.level} · ${y.facultyName}` : null;
    }
    case "moduleId":
      return names.modules[id]?.name ?? null;
    case "courseId":
    case "mergedInto":
      return names.courses[id]?.name ?? null;
    case "examId":
      return names.exams[id]?.label ?? null;
    case "userId":
    case "staffAdded":
    case "staffRemoved":
      return names.users[id]?.label ?? null;
  }
  return null;
}

const ID_FIELDS = new Set(["facultyId", "sourceFacultyId", "studyYearId", "facultyYearId", "copiedFrom", "moduleId", "courseId", "mergedInto", "examId", "userId", "staffAdded", "staffRemoved"]);

function formatString(key: string, value: string, names: AuditNames): string {
  if (ID_FIELDS.has(key)) return idLabel(key, value, names) ?? `${value} (supprimé)`;
  if (ISO_DATE.test(value)) return formatDateTime(value);
  if (key === "role") return ROLE_LABELS[value as Role] ?? value;
  if (key === "period") return periodLabel(value);
  if (key === "kind") return kindLabel(value);
  if (key === "length") return GRANT_LENGTH_LABELS[value] ?? value;
  return ENUM_LABELS[value] ?? value;
}

/** Options of a question, one per line: "A ✓ Texte". */
function formatOptions(value: unknown[]): string | null {
  if (!value.every((o) => isObject(o) && typeof o.label === "string")) return null;
  return value
    .map((o) => {
      const opt = o as Record<string, unknown>;
      return `${opt.label} ${opt.isCorrect === true ? "✓" : "·"} ${String(opt.text ?? "")}`;
    })
    .join("\n");
}

/** A value as the admin reads it. Objects become "Clé : valeur" lines. */
export function formatAuditValue(key: string, value: unknown, names: AuditNames): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Oui" : "Non";
  if (typeof value === "number") {
    if (PRICE_KEYS.has(key)) return formatPrice(value);
    return /year/i.test(key) ? String(value) : value.toLocaleString("fr-FR");
  }
  if (typeof value === "string") return formatString(key, value, names);
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    if (key === "options") {
      const options = formatOptions(value);
      if (options !== null) return options;
    }
    if (key === "facultyIds") return value.map((id) => names.faculties[String(id)]?.name ?? String(id)).join(", ");
    if (value.every((v) => typeof v === "string" || typeof v === "number")) {
      return value.length > 12 ? `${value.slice(0, 12).join(", ")}… (${value.length})` : value.join(", ");
    }
    return JSON.stringify(value);
  }
  if (isObject(value)) {
    return Object.entries(value)
      .map(([k, v]) => `${fieldLabel(k)} : ${formatAuditValue(k, v, names)}`)
      .join("\n");
  }
  return String(value);
}

// ------------------------------------------------------------
// Word diff
// ------------------------------------------------------------

export interface WordPart {
  kind: "same" | "added" | "removed";
  text: string;
}

/** Long or multi-line texts get a word diff; short values are shown side by side. */
export function isLongText(a: string, b: string): boolean {
  return Math.max(a.length, b.length) > 60 || a.includes("\n") || b.includes("\n");
}

/** Above this many token pairs the LCS table gets too big: the whole texts are swapped. */
const MAX_CELLS = 2_000_000;

function tokens(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t !== "");
}

function push(parts: WordPart[], kind: WordPart["kind"], text: string) {
  if (text === "") return;
  const last = parts[parts.length - 1];
  if (last?.kind === kind) last.text += text;
  else parts.push({ kind, text });
}

/**
 * Words removed from `before` and added in `after` (whitespace kept as tokens, so joining
 * the "same" + "removed" parts gives `before` back, "same" + "added" gives `after`).
 */
export function wordDiff(before: string, after: string): WordPart[] {
  const a = tokens(before);
  const b = tokens(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const parts: WordPart[] = [];
  push(parts, "same", a.slice(0, start).join(""));
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  if (midA.length * midB.length > MAX_CELLS) {
    push(parts, "removed", midA.join(""));
    push(parts, "added", midB.join(""));
  } else {
    lcsParts(midA, midB, parts);
  }
  push(parts, "same", a.slice(endA).join(""));
  return parts;
}

function lcsParts(a: string[], b: string[], parts: WordPart[]): void {
  const n = a.length;
  const m = b.length;
  // lengths[i][j] = LCS of a[i:] and b[j:], one flat array
  const width = m + 1;
  const lengths = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lengths[i * width + j] = a[i] === b[j] ? lengths[(i + 1) * width + j + 1] + 1 : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push(parts, "same", a[i]);
      i++;
      j++;
    } else if (lengths[(i + 1) * width + j] >= lengths[i * width + j + 1]) {
      push(parts, "removed", a[i++]);
    } else {
      push(parts, "added", b[j++]);
    }
  }
  while (i < n) push(parts, "removed", a[i++]);
  while (j < m) push(parts, "added", b[j++]);
}
