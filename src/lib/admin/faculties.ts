// Pure helpers of the faculty admin (part 4.2): slug and code suggestions, masked
// emails, emblem file checks, the faculty list's search / filter and the
// "Prévenir" rules. Shared by the server, the forms and tests.

import { normalizeSearch } from "@/lib/sessions/exam-filters";
import { RESERVED_SLUGS, isValidFacultySlug } from "@/lib/faculty/slug";
import { formatPrice } from "@/lib/format";
import type { LevelPrice } from "@/types/admin-faculties";

// ------------------------------------------------------------
// Colors
// ------------------------------------------------------------

/** The `--faculty-*` palette keys of globals.css, in swatch order. */
export const FACULTY_COLORS = ["red", "teal", "violet", "amber", "blue", "green", "pink", "slate"] as const;
export type FacultyColor = (typeof FACULTY_COLORS)[number];

export const FACULTY_COLOR_LABELS: Record<FacultyColor, string> = {
  red: "Rouge",
  teal: "Turquoise",
  violet: "Violet",
  amber: "Ambre",
  blue: "Bleu",
  green: "Vert",
  pink: "Rose",
  slate: "Ardoise",
};

// ------------------------------------------------------------
// Slug and code
// ------------------------------------------------------------

const SLUG_MAX = 40;

/** Accents removed, lowercase: "Sidi Bel Abbès" → "sidi bel abbes". */
function plain(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "Sidi Bel Abbès" → "sidi-bel-abbes": lowercase a–z words joined by dashes (digits dropped). */
export function suggestSlug(name: string): string {
  return plain(name)
    .replace(/[^a-z]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");
}

/** Why a slug can't be used, in French, or null when it can (uniqueness is checked by the server). */
export function slugProblem(slug: string): string | null {
  if (slug.length < 2) return "Au moins 2 lettres.";
  if (slug.length > SLUG_MAX) return `${SLUG_MAX} caractères maximum.`;
  if (RESERVED_SLUGS.has(slug)) return "Ce mot est réservé par l'application.";
  if (!isValidFacultySlug(slug)) return "Lettres minuscules sans accent, mots séparés par un tiret.";
  return null;
}

const CODE_PATTERN = /^[A-Z]{3}$/;

export function isValidFacultyCode(code: string): boolean {
  return CODE_PATTERN.test(code);
}

/**
 * 3 uppercase letters from the name, not in `taken`: the first three letters, then
 * the first letter with two later letters in name order ("Annaba" → ANN, then ANA, ANB…),
 * then any letters of the alphabet after the first one. Accents and spaces ignored.
 */
export function suggestCode(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((c) => c.toUpperCase()));
  const letters = plain(name).replace(/[^a-z]/g, "").toUpperCase();
  const free = (code: string) => (!used.has(code) ? code : null);

  if (letters.length >= 3) {
    const direct = free(letters.slice(0, 3));
    if (direct) return direct;
    for (let i = 1; i < letters.length; i++) {
      for (let j = i + 1; j < letters.length; j++) {
        const code = free(letters[0] + letters[i] + letters[j]);
        if (code) return code;
      }
    }
  }
  const head = letters[0] ?? "X";
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  // Keep the second letter of the name when there is one ("ORxx"), then any
  for (const b of [...new Set([letters[1] ?? "", ...alphabet].filter(Boolean))]) {
    for (const c of alphabet) {
      const code = free(head + b + c);
      if (code) return code;
    }
  }
  return head.padEnd(3, "X");
}

// ------------------------------------------------------------
// Interested people
// ------------------------------------------------------------

/** "ahmed@gmail.com" → "a***@gmail.com" (never more than the first letter of the name). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

/** One field of a CSV line: quoted when it holds a comma, a quote or a line break; formulas defused. */
function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export interface InterestCsvRow {
  email: string;
  createdAt: Date;
  notifiedAt: Date | null;
}

/** "email,inscrit_le,prevenu_le" then one line per person (ISO dates, empty when not notified). */
export function interestsCsv(rows: readonly InterestCsvRow[]): string {
  const lines = rows.map((r) => [r.email, r.createdAt.toISOString(), r.notifiedAt?.toISOString() ?? ""].map(csvField).join(","));
  return ["email,inscrit_le,prevenu_le", ...lines].join("\r\n");
}

/** Why "Prévenir" can't run yet (decision A7), or null when it can. */
export function notifyBlockReason(input: { isActive: boolean; openYears: number; pending: number }): string | null {
  if (!input.isActive) return "Rends d'abord la faculté visible (Active).";
  if (input.openYears === 0) return "Ouvre d'abord au moins une année proposée à l'achat.";
  if (input.pending === 0) return "Tout le monde a déjà été prévenu.";
  return null;
}

/** People emailed per round trip of "Prévenir" (each one is still sent and marked one by one). */
export const NOTIFY_BATCH = 20;

// ------------------------------------------------------------
// Emblem file
// ------------------------------------------------------------

/** Biggest emblem accepted by the server (the browser sends a ~256×256 WebP, far below). */
export const EMBLEM_MAX_BYTES = 300 * 1024;
/** Side of the emblem the browser produces. */
export const EMBLEM_SIDE = 256;
export const EMBLEM_ACCEPT = "image/png,image/webp";

export type EmblemType = { mime: "image/png" | "image/webp"; ext: "png" | "webp" };

/** PNG or WebP from the first bytes (never trust the name or the browser's type). No SVG, no JPEG. */
export function detectEmblemType(b: Uint8Array): EmblemType | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return { mime: "image/png", ext: "png" };
  }
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

/** Width and height read from the PNG / WebP header, or null when it can't be read. */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const type = detectEmblemType(b);
  if (type?.ext === "png") {
    // IHDR is the first chunk: width and height at bytes 16–23
    if (b.length < 24) return null;
    return { width: u32be(b, 16), height: u32be(b, 20) };
  }
  if (type?.ext === "webp" && b.length >= 30) {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === "VP8X") return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
    if (chunk === "VP8L" && b[20] === 0x2f) {
      const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8 ") return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  return null;
}

export type EmblemProblem = "empty" | "too_large" | "bad_type" | "not_square";

export const EMBLEM_ERRORS: Record<EmblemProblem, string> = {
  empty: "Choisis une image.",
  too_large: `L'image dépasse ${EMBLEM_MAX_BYTES / 1024} Ko.`,
  bad_type: "PNG ou WebP uniquement (pas de SVG).",
  not_square: "L'image doit être carrée.",
};

/** The server's checks on the uploaded bytes: size, real type, square. */
export function checkEmblemBytes(bytes: Uint8Array): { ok: true; type: EmblemType } | { ok: false; problem: EmblemProblem } {
  if (bytes.length === 0) return { ok: false, problem: "empty" };
  if (bytes.length > EMBLEM_MAX_BYTES) return { ok: false, problem: "too_large" };
  const type = detectEmblemType(bytes);
  if (!type) return { ok: false, problem: "bad_type" };
  const size = imageSize(bytes);
  if (!size || size.width !== size.height || size.width === 0) return { ok: false, problem: "not_square" };
  return { ok: true, type };
}

/** `faculties/<id>/<sha256>.webp`: a new key for every new image (no stale CDN copy). */
export function emblemKeyFor(facultyId: string, sha256: string, ext: EmblemType["ext"]): string {
  return `faculties/${facultyId}/${sha256}.${ext}`;
}

// ------------------------------------------------------------
// Faculty list ("Facultés" tab): search and status filter
// ------------------------------------------------------------

export const FACULTY_STATUSES = ["active", "hidden"] as const;
export type FacultyStatusFilter = (typeof FACULTY_STATUSES)[number];

interface SearchableFaculty {
  name: string;
  slug: string;
  code: string;
  fullName: string;
  isActive: boolean;
}

/** Every word must appear in the name, slug, code or full name (accent- and case-insensitive); statuses OR'ed. */
export function filterFacultyRows<T extends SearchableFaculty>(rows: readonly T[], query: string, statuses: readonly string[]): T[] {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (statuses.length > 0 && !statuses.includes(row.isActive ? "active" : "hidden")) return false;
    const text = normalizeSearch(`${row.name} ${row.slug} ${row.code} ${row.fullName}`);
    return words.every((w) => text.includes(w));
  });
}

/** What ties a faculty to its years (decision A3). */
export interface FacultyUsage {
  /** Modules in its years (content). */
  modules: number;
  subscriptions: number;
  codes: number;
  payments: number;
  receipts: number;
  sessions: number;
}

export const NO_USAGE: FacultyUsage = { modules: 0, subscriptions: 0, codes: 0, payments: 0, receipts: 0, sessions: 0 };

/** The slug can change while no year has content, subscriptions or codes (links and printed codes stay valid). */
export function isSlugLocked(u: FacultyUsage): boolean {
  return u.modules + u.subscriptions + u.codes > 0;
}

/** Deleting needs every count at 0; otherwise "Masquer" is the way out. */
export function canDeleteFaculty(u: FacultyUsage): boolean {
  return Object.values(u).every((n) => n === 0);
}

// ------------------------------------------------------------
// One price per level in every faculty (cross-faculty part 3, V4)
// ------------------------------------------------------------

/**
 * Levels whose current price differs between faculties: level id → its prices (cheapest
 * first). Levels with one price everywhere, or open in one faculty only, are left out.
 */
export function priceGaps(prices: readonly LevelPrice[]): Map<string, LevelPrice[]> {
  const byLevel = new Map<string, LevelPrice[]>();
  for (const p of prices) byLevel.set(p.studyYearId, [...(byLevel.get(p.studyYearId) ?? []), p]);
  const gaps = new Map<string, LevelPrice[]>();
  for (const [level, list] of byLevel) {
    if (new Set(list.map((p) => p.price)).size > 1) gaps.set(level, [...list].sort((a, b) => a.price - b.price));
  }
  return gaps;
}

/** "la 3ème année", "le Résidanat". */
function withArticle(levelName: string): string {
  return /année$/i.test(levelName) ? `la ${levelName.charAt(0).toLowerCase()}${levelName.slice(1)}` : `le ${levelName}`;
}

/**
 * The admin's warning for `facultyId`, from the level's prices in every faculty, or null when
 * no other faculty has a different price: "Attention : la 3ème année coûte 2 000 DA à Oran et
 * 2 500 DA ici. Avec les visites, …".
 */
export function priceGapNote(levelName: string, facultyId: string, prices: readonly LevelPrice[]): string | null {
  const here = prices.find((p) => p.facultyId === facultyId);
  if (!here) return null;
  const others = prices.filter((p) => p.facultyId !== facultyId && p.price !== here.price).sort((a, b) => a.price - b.price);
  if (others.length === 0) return null;
  const parts = [...others.map((p) => `${formatPrice(p.price)} à ${p.facultyName}`), `${formatPrice(here.price)} ici`];
  const list = `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`;
  return `Attention : ${withArticle(levelName)} coûte ${list}. Avec les visites, les étudiants achèteront là où c'est le moins cher.`;
}
