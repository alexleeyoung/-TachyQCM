// Password reset and change: paths and small rules shared by pages, actions and tests.

export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const PASSWORD_SETTINGS_PATH = "/settings/password";

/** Login error for a wrong email or password: the form adds a "Le réinitialiser" link under it. */
export const WRONG_CREDENTIALS_MESSAGE = "Email ou mot de passe incorrect.";

/** Same check as the Zod email schema, loose on purpose: only used to prefill a field. */
function plausibleEmail(value: string | undefined | null): string | null {
  const email = value?.trim().toLowerCase() ?? "";
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** "Mot de passe oublié ?" carrying the email typed on the login form. */
export function forgotPasswordHref(email?: string | null): string {
  const value = plausibleEmail(email);
  return value ? `${FORGOT_PASSWORD_PATH}?email=${encodeURIComponent(value)}` : FORGOT_PASSWORD_PATH;
}

/** Login page after a successful reset, the email prefilled. */
export function afterResetLoginPath(email?: string | null): string {
  const value = plausibleEmail(email);
  return value ? `/login?reset=1&email=${encodeURIComponent(value)}` : "/login?reset=1";
}

/** Value of `?email=` to prefill a form (anything else is ignored). */
export function prefillEmail(param: string | string[] | undefined): string | undefined {
  return plausibleEmail(typeof param === "string" ? param : undefined) ?? undefined;
}
