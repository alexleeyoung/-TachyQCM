"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { signIn, signOut, unstable_update } from "@/lib/auth";
import { LOGIN_PATH, afterRegisterPath, safeCallbackUrl } from "@/lib/auth/routes";
import { REPLACED_LOGIN_PATH } from "@/lib/auth/session";
import { verifyWaitPath } from "@/lib/auth/verification";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { WRONG_CREDENTIALS_MESSAGE, afterResetLoginPath } from "@/lib/auth/password";
import {
  changePasswordSchema,
  fieldErrorsOf,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type FieldErrors,
} from "@/lib/auth/validation";
import {
  changePassword,
  changeUnverifiedEmail,
  createUserWithPassword,
  getAccountEmail,
  requestPasswordReset,
  requestPasswordSetup,
  resendEmailVerification,
  resetPassword,
  startEmailVerification,
} from "@/server/account";
import { releaseSession } from "@/server/active-session";
import { getPendingSession, getSessionUser, requireActiveUser, requireSignedIn } from "@/server/auth";
import { getFacultyBySlug } from "@/server/faculties";
import { emailKey, ipEmailKey, ipKey, minutesFromCode, minutesMessage, retryMessage } from "@/lib/rate-limit";
import { checkRateLimits, clientIp, rateLimit } from "@/server/rate-limit";
import type { ActivationView } from "@/types/activation";

export interface FormState {
  error?: string;
  message?: string;
  fieldErrors?: FieldErrors;
  /** Submitted values to refill the form after an error (never passwords). */
  values?: Record<string, string>;
  /** A faculty the success concerns, e.g. a code redeemed for another faculty ("Aller à Oran"). */
  faculty?: { slug: string; name: string };
  /** A redeemed code: the success popup's data (payment success). */
  activation?: ActivationView;
  /** Signed in: where the client navigates (a full page load). */
  redirectTo?: string;
}

const GENERIC_LOGIN_ERROR = WRONG_CREDENTIALS_MESSAGE;
const RATE_LIMITED = "Trop de tentatives. Réessaie dans 15 minutes.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function requestIp(): Promise<string> {
  return clientIp(await headers());
}

/** Maps an Auth.js error from signIn() to a message; rethrows anything else (including redirects). */
function loginErrorMessage(error: unknown): string {
  if (!(error instanceof AuthError)) throw error;
  const code = "code" in error ? (error as { code?: string }).code : undefined;
  const minutes = minutesFromCode(code);
  if (minutes !== null) return minutesMessage(minutes);
  if (error.type === "CredentialsSignin") return GENERIC_LOGIN_ERROR;
  return "La connexion a échoué. Réessaie.";
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = loginSchema.safeParse({
    email: values.email,
    password: text(formData, "password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const redirectTo = safeCallbackUrl(text(formData, "callbackUrl"));
  try {
    await signIn("credentials", { ...parsed.data, redirect: false, redirectTo });
  } catch (error) {
    return { error: loginErrorMessage(error), values };
  }
  // The client does a full navigation: a router redirect to /continue (a route handler) left
  // "/continue" in the address bar under the page the proxy chose (waiting screen, confirm
  // screen), and that page's Server Actions then posted to /continue (405)
  return { redirectTo };
}

export async function googleSignInAction(formData: FormData): Promise<void> {
  await signIn("google", { redirectTo: safeCallbackUrl(text(formData, "callbackUrl")) });
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { name: text(formData, "name"), email: text(formData, "email") };
  const limited = await checkRateLimits([["register", ipKey(await requestIp())]]);
  if (!limited.success) return { error: retryMessage(limited.reset), values };

  const parsed = registerSchema.safeParse({
    ...values,
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
    acceptTerms: formData.get("acceptTerms") ?? undefined,
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const { name, email, password } = parsed.data;
  try {
    const created = await createUserWithPassword({ name, email, password });
    if (!created) {
      return {
        error: "Un compte existe déjà avec cet email. Connecte-toi ou utilise « Mot de passe oublié ».",
        values,
      };
    }
  } catch (error) {
    console.error("[register] failed", error);
    return { error: "La création du compte a échoué. Réessaie.", values };
  }

  // From a faculty landing page: that faculty's subscription page (unknown slugs → the picker),
  // reached once the email is confirmed
  const slug = text(formData, "faculty");
  const faculty = isValidFacultySlug(slug) ? await getFacultyBySlug(slug) : null;
  const target = afterRegisterPath(faculty?.isActive ? faculty.slug : null);

  // The account exists from here: a failed email must not block it (the waiting screen can resend)
  let sent = false;
  try {
    sent = await startEmailVerification(email, target);
  } catch (error) {
    console.error("[register] verification email failed", error);
  }

  try {
    await signIn("credentials", { email, password, redirectTo: verifyWaitPath(target, { failed: !sent }) });
  } catch (error) {
    return { error: loginErrorMessage(error), values };
  }
  return {};
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  // Per IP, and per email from any IP (no inbox flooding)
  const limited = await checkRateLimits([
    ["forgot-password", ipKey(await requestIp())],
    ["forgot-password-email", emailKey(parsed.data.email)],
  ]);
  if (!limited.success) return { error: retryMessage(limited.reset), values };

  try {
    await requestPasswordReset(parsed.data.email);
  } catch (error) {
    // Same answer either way: no account enumeration
    console.error("[forgot-password] failed", error);
  }
  return { message: "Si un compte existe avec cet email, tu vas recevoir un lien.", values };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const limited = await checkRateLimits([["reset-password", ipKey(await requestIp())]]);
  if (!limited.success) return { error: retryMessage(limited.reset) };

  const parsed = resetPasswordSchema.safeParse({
    token: text(formData, "token"),
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  let result;
  try {
    result = await resetPassword(parsed.data.token, parsed.data.password);
  } catch (error) {
    console.error("[reset-password] failed", error);
    return { error: "La réinitialisation a échoué. Réessaie." };
  }
  if (result.status === "expired") return { error: "Ce lien a expiré. Demande un nouveau lien." };
  if (result.status !== "valid") return { error: "Ce lien n'est plus valable. Demande un nouveau lien." };
  redirect(afterResetLoginPath(result.email));
}

/** /settings/password (decision P1): the student stays signed in here (P2). */
export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireActiveUser();
  if (!(await rateLimit("change-password", `user:${user.id}`))) return { error: RATE_LIMITED };

  const parsed = changePasswordSchema.safeParse({
    currentPassword: text(formData, "currentPassword"),
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  let outcome;
  try {
    outcome = await changePassword(user.id, parsed.data.currentPassword, parsed.data.password);
  } catch (error) {
    console.error("[change-password] failed", error);
    return { error: "Le changement a échoué. Réessaie." };
  }
  if (outcome === "wrong-current") return { fieldErrors: { currentPassword: ["Mot de passe actuel incorrect."] } };
  if (outcome !== "ok") return { error: "Ton compte n'a pas encore de mot de passe." };
  return { message: "Mot de passe modifié. Un email de confirmation t'a été envoyé." };
}

/** Google-only account: emails a link to create a first password. */
export async function requestPasswordSetupAction(): Promise<FormState> {
  const user = await requireActiveUser();
  // Shares the per-email limit of "Mot de passe oublié" (same kind of email to the same inbox)
  const email = await getAccountEmail(user.id);
  const limited = await checkRateLimits([
    ["forgot-password", `user:${user.id}`],
    ["forgot-password-email", emailKey(email ?? user.id)],
  ]);
  if (!limited.success) return { error: retryMessage(limited.reset) };
  try {
    const outcome = await requestPasswordSetup(user.id);
    if (outcome === "has-password") return { error: "Ton compte a déjà un mot de passe." };
  } catch (error) {
    console.error("[password-setup] failed", error);
    return { error: SEND_FAILED };
  }
  return { message: "Lien envoyé ! Ouvre l'email pour créer ton mot de passe (valable 1 heure)." };
}

const SEND_FAILED = "L'envoi de l'email a échoué. Réessaie dans un instant.";

/** Where the link should lead once clicked (the waiting screen's callbackUrl), or nothing. */
function nextTarget(formData: FormData | undefined): string | undefined {
  return safeCallbackUrl(formData ? text(formData, "callbackUrl") : "", "") || undefined;
}

/** "Renvoyer l'email" (waiting screen and dashboard banner): unverified students reach it too. */
export async function resendVerificationAction(_prev: FormState, formData?: FormData): Promise<FormState> {
  const user = await requireSignedIn();
  const [ip, email] = await Promise.all([requestIp(), getAccountEmail(user.id)]);
  const limited = await checkRateLimits([["resend-verification", ipEmailKey(ip, email ?? user.id)]]);
  if (!limited.success) return { error: retryMessage(limited.reset) };
  try {
    const result = await resendEmailVerification(user.id, nextTarget(formData));
    if (result === "too_soon") return { error: "Attends une minute avant de renvoyer l'email." };
    if (result === "already_verified") return { message: "Ton email est déjà confirmé." };
    if (result === "failed") return { error: SEND_FAILED };
    return { message: "Email envoyé. Vérifie ta boîte de réception (et les spams)." };
  } catch (error) {
    console.error("[resend-verification] failed", error);
    return { error: SEND_FAILED };
  }
}

/** "Changer d'email" on the waiting screen: fixes a typo before the address is confirmed. */
export async function changeEmailAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireSignedIn();
  // Staff addresses are changed by an admin, never here
  if (user.role !== "USER") return { error: "Action réservée aux étudiants." };
  const values = { email: text(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  if (!(await rateLimit("change-email", user.id))) return { error: "Trop de changements. Réessaie dans une heure.", values };
  try {
    const result = await changeUnverifiedEmail(user.id, parsed.data.email, nextTarget(formData));
    if (result === "taken") return { error: "Un compte existe déjà avec cet email.", values };
    if (result === "same") return { error: "C'est déjà ton adresse actuelle.", values };
    if (result === "already_verified") return { error: "Ton email est déjà confirmé." };
    if (result === "failed") return { error: "Adresse changée, mais l'envoi de l'email a échoué. Renvoie-le dans un instant." };
    return { message: `Email envoyé à ${parsed.data.email}.` };
  } catch (error) {
    console.error("[change-email] failed", error);
    return { error: "Le changement a échoué. Réessaie.", values };
  }
}

/**
 * After the link was clicked (here or on another device): the token learns it (the jwt callback
 * re-reads the database). Returns where to go, or null while the email isn't confirmed. A full
 * navigation follows on the client once this response's cookie is stored (like the takeover).
 */
export async function refreshVerificationAction(callbackUrl: string): Promise<{ to: string | null }> {
  const user = await getSessionUser();
  if (!user) return { to: LOGIN_PATH };
  const to = safeCallbackUrl(callbackUrl);
  if (user.verified) return { to };
  const session = await unstable_update({ user: { verified: true } });
  return { to: session?.user?.verified ? to : null };
}

export async function signOutAction(): Promise<void> {
  const user = await getSessionUser();
  // Frees the account (only if this session still holds it), so the next login isn't asked anything
  if (user) await releaseSession(user.id, user.sessionId);
  await signOut({ redirectTo: LOGIN_PATH });
}

/**
 * /login/confirm "Continuer ici": this login takes the account (the jwt callback writes the claim
 * on the update), the other device is logged out at its next check. Returns where to go instead
 * of redirecting: a redirect would render the next page in a request that still carries the
 * pending cookie, and the proxy would write that cookie back over the new one. The client does a
 * full navigation once this response (and its cookie) is in.
 */
export async function takeOverSessionAction(formData: FormData): Promise<{ to: string } | { error: string }> {
  const callbackUrl = safeCallbackUrl(text(formData, "callbackUrl"));
  const pending = await getPendingSession();
  if (!pending) return { to: LOGIN_PATH };
  const limited = await checkRateLimits([["takeover", `user:${pending.id}`]]);
  if (!limited.success) return { error: retryMessage(limited.reset) };
  const session = await unstable_update({ user: { status: "active" } });
  return { to: session?.user?.status === "active" ? callbackUrl : LOGIN_PATH };
}

/** /login/confirm "Annuler": this login is dropped; the other device keeps the account. */
export async function cancelPendingLoginAction(): Promise<void> {
  await signOut({ redirectTo: LOGIN_PATH });
}

/** "Se reconnecter" of the replaced-session dialog: clears this cookie only (the account belongs to the other login). */
export async function endReplacedSessionAction(): Promise<void> {
  await signOut({ redirectTo: REPLACED_LOGIN_PATH });
}
