// Faculty slugs are the first URL segment (`/alger/dashboard`), so they must never
// shadow an app route. Pure: shared by the server, the admin forms and tests.

/** First path segments the app already uses (or will): never a faculty slug. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify-email",
  "continue",
  "account-gone",
  "admin",
  "redaction",
  "api",
  "settings",
  "account",
  "sessions",
  "dashboard",
  "subscription",
  "favorites",
  "statistics",
  "comments",
  "questions",
  "profil",
  "seed",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "manifest.webmanifest",
  "facultes",
  "faculties",
  // Global admin pages and old admin URLs (`/admin/<section>` wins over `/admin/[faculty]`)
  "payments",
  "structure",
  "exams",
  "users",
  "audit",
  "about",
  "contact",
  "legal",
  "privacy",
  "terms",
  "help",
  "static",
  "public",
  "assets",
  "images",
]);

/** Lowercase a–z words joined by single dashes, 2–40 characters. */
const SLUG_PATTERN = /^[a-z]+(?:-[a-z]+)*$/;

export function isValidFacultySlug(slug: string): boolean {
  return slug.length >= 2 && slug.length <= 40 && SLUG_PATTERN.test(slug) && !RESERVED_SLUGS.has(slug);
}
