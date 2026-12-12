// Comments under a question (comments part 1): pure rules, shared by the server and the client.

export const COMMENT_MIN = 3;
export const COMMENT_MAX = 1000;
/** Comments loaded per page. */
export const COMMENTS_PAGE = 10;
/** A comment of the last 24 h without votes gets the "Nouveau" tag. */
export const NEW_COMMENT_MS = 24 * 60 * 60 * 1000;

export type CommentSort = "top" | "recent";
export const COMMENT_SORTS: CommentSort[] = ["top", "recent"];
export const SORT_LABELS: Record<CommentSort, string> = { top: "Les plus utiles", recent: "Récents" };

export type BodyCheck = { ok: true; body: string } | { ok: false; error: string };

// Links: a scheme, "www.", or a word followed by a common top-level domain
const LINK_PATTERNS = [
  /\bhttps?:\/\//i,
  /\bwww\./i,
  /\b[a-z0-9-]{2,}\.(?:com|net|org|dz|fr|io|me|info|xyz|ly|gl|app|site|online|link|to)\b/i,
];

// Algerian numbers: +213 / 00213, or a 10-digit mobile number 05 / 06 / 07 (spaces, dots and dashes allowed)
const PHONE_PATTERNS = [/(?:\+|\b00)213(?:[\s.-]?\d){8,9}\b/, /\b0[5-7](?:[\s.-]?\d){8}\b/];

// Approval codes: TQ-ALG-7K2P-9XWD (and the old TQ-7K2P-9XWD), with or without separators
const CODE_PATTERNS = [/\bTQ[\s-]?[A-Z]{3}[\s-]?[A-Z0-9]{4}[\s-]?[A-Z0-9]{4}\b/i, /\bTQ[\s-]?[A-Z0-9]{4}[\s-]?[A-Z0-9]{4}\b/i];

/** Trims, unifies line breaks and keeps at most one empty line in a row. */
export function normalizeBody(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type ContentProblem = "link" | "phone" | "code";

/** Links, phone numbers and approval codes: refused in comments, display names and bios (part 6). */
export function contentProblem(text: string): ContentProblem | null {
  if (LINK_PATTERNS.some((p) => p.test(text))) return "link";
  if (PHONE_PATTERNS.some((p) => p.test(text))) return "phone";
  if (CODE_PATTERNS.some((p) => p.test(text))) return "code";
  return null;
}

/** "… dans les commentaires" / "… dans ton profil". */
export function contentProblemText(problem: ContentProblem, where: string): string {
  if (problem === "link") return `Les liens ne sont pas autorisés ${where}.`;
  if (problem === "phone") return `Les numéros de téléphone ne sont pas autorisés ${where}.`;
  return "Les codes d'activation ne doivent pas être partagés.";
}

/** The cleaned body, or the French reason it is refused. */
export function checkCommentBody(raw: string): BodyCheck {
  const body = normalizeBody(raw);
  if (body.length < COMMENT_MIN) return { ok: false, error: `Ton commentaire doit faire au moins ${COMMENT_MIN} caractères.` };
  if (body.length > COMMENT_MAX) return { ok: false, error: `Ton commentaire ne peut pas dépasser ${COMMENT_MAX} caractères.` };
  const problem = contentProblem(body);
  if (problem) return { ok: false, error: contentProblemText(problem, "dans les commentaires") };
  return { ok: true, body };
}

/** Long comments are folded after 6 lines ("Lire la suite"); estimated from the text, no measuring. */
export function needsFold(body: string): boolean {
  return body.length > 360 || body.split("\n").length > 6;
}

export function isNewComment(createdAt: string, upCount: number, now: number): boolean {
  return upCount === 0 && now - new Date(createdAt).getTime() < NEW_COMMENT_MS;
}

// ------------------------------------------------------------
// Author shown on a comment (never the id or the email)
// ------------------------------------------------------------

export const ANONYMOUS_NAME = "Étudiant TachyQCM";

export function displayName(name: string | null): string {
  const clean = (name ?? "").trim().replace(/\s+/g, " ");
  return clean || ANONYMOUS_NAME;
}

export function nameInitials(name: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "É";
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Highest level of a student's running subscriptions in the faculty (Résidanat sorts last). */
export function topLevel<T extends { sortOrder: number }>(levels: T[]): T | null {
  return levels.reduce<T | null>((best, l) => (best === null || l.sortOrder > best.sortOrder ? l : best), null);
}

// ------------------------------------------------------------
// Cursor of the "Voir plus" pages
// ------------------------------------------------------------

export interface CommentCursor {
  /** upCount of the last comment ("top" sort only). */
  up: number;
  /** ISO creation date of the last comment. */
  at: string;
  id: string;
}

export function encodeCursor(c: CommentCursor): string {
  return `${c.up}~${c.at}~${c.id}`;
}

export function decodeCursor(raw: string | null | undefined): CommentCursor | null {
  if (!raw) return null;
  const [up, at, id, ...rest] = raw.split("~");
  if (rest.length > 0 || !up || !at || !id) return null;
  const n = Number(up);
  if (!Number.isInteger(n) || n < 0 || Number.isNaN(Date.parse(at)) || !/^[a-z0-9]{8,40}$/i.test(id)) return null;
  return { up: n, at, id };
}

/** Pages can overlap when votes move comments between two loads: keep the first copy. */
export function mergePages<T extends { id: string }>(current: T[], next: T[]): T[] {
  const seen = new Set(current.map((c) => c.id));
  return [...current, ...next.filter((c) => !seen.has(c.id))];
}

// ------------------------------------------------------------
// Who may use comments (C8: staff and chosen students until moderation exists)
// ------------------------------------------------------------

export interface CommentsAccessConfig {
  /** "all" opens comments to every student; anything else = beta. */
  mode: string | undefined;
  /** Comma-separated emails of the beta students. */
  betaEmails: string | undefined;
}

export function commentsOpenTo(user: { role: string; email: string }, config: CommentsAccessConfig): boolean {
  if (config.mode === "all") return true;
  if (user.role === "ADMIN" || user.role === "SUB_ADMIN") return true;
  const beta = (config.betaEmails ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return beta.includes(user.email.toLowerCase());
}
