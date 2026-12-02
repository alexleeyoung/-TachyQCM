// Route rules shared by the proxy and the auth pages.

export const LOGIN_PATH = "/login";
export const DEFAULT_REDIRECT = "/dashboard";
export const AFTER_REGISTER_REDIRECT = "/subscription";

const STUDENT_PREFIXES = ["/dashboard", "/sessions", "/favorites", "/statistics", "/subscription", "/settings"];
const ADMIN_PREFIX = "/admin";

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isAdminRoute(pathname: string): boolean {
  return matches(pathname, ADMIN_PREFIX);
}

/** Routes that need a session (student area and admin panel). Everything else is public. */
export function isProtectedRoute(pathname: string): boolean {
  return isAdminRoute(pathname) || STUDENT_PREFIXES.some((p) => matches(pathname, p));
}

/** Only same-origin paths are accepted as a redirect target (no open redirect). */
export function safeCallbackUrl(value: unknown, fallback: string = DEFAULT_REDIRECT): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  // Don't send people back to the auth pages after signing in
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(value)) return fallback;
  return value;
}
