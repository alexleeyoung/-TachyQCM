"use server";

import { AuthError } from "next-auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { signIn, signOut } from "@/lib/auth";
import { afterRegisterPath, safeCallbackUrl } from "@/lib/auth/routes";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import {
  fieldErrorsOf,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type FieldErrors,
} from "@/lib/auth/validation";
import {
  createUserWithPassword,
  requestPasswordReset,
  resendEmailVerification,
  resetPassword,
  startEmailVerification,
} from "@/server/account";
import { getSessionUser, requireUser } from "@/server/auth";
import { removeDevice, removeDeviceById } from "@/server/devices";
import { getFacultyBySlug } from "@/server/faculties";
import { clientIp, rateLimit } from "@/server/rate-limit";

export interface FormState {
  error?: string;
  message?: string;
  fieldErrors?: FieldErrors;
  /** Submitted values to refill the form after an error (never passwords). */
  values?: Record<string, string>;
  /** A faculty the success concerns, e.g. a code redeemed for another faculty ("Aller à Oran"). */
  faculty?: { slug: string; name: string };
}

const GENERIC_LOGIN_ERROR = "Email ou mot de passe incorrect.";
const RATE_LIMITED = "Trop de tentatives. Réessaie dans 15 minutes.";
const DEVICE_LIMIT =
  "Tu es déjà connecté sur 2 appareils. Déconnecte un appareil depuis ton compte pour continuer.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function ipKey(email: string): Promise<string> {
  return `${clientIp(await headers())}:${email.trim().toLowerCase()}`;
}

/** Maps an Auth.js error from signIn() to a message; rethrows anything else (including redirects). */
function loginErrorMessage(error: unknown): string {
  if (!(error instanceof AuthError)) throw error;
  const code = "code" in error ? (error as { code?: string }).code : undefined;
  if (code === "DeviceLimit") return DEVICE_LIMIT;
  if (code === "RateLimited") return RATE_LIMITED;
  if (error.type === "CredentialsSignin") return GENERIC_LOGIN_ERROR;
  return "La connexion a échoué. Réessaie.";
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = loginSchema.safeParse({
    email: values.email,
    password: text(formData, "password"),
    deviceId: text(formData, "deviceId"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  try {
    await signIn("credentials", {
      ...parsed.data,
      redirectTo: safeCallbackUrl(text(formData, "callbackUrl")),
    });
  } catch (error) {
    return { error: loginErrorMessage(error), values };
  }
  return {};
}

export async function googleSignInAction(formData: FormData): Promise<void> {
  await signIn("google", { redirectTo: safeCallbackUrl(text(formData, "callbackUrl")) });
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { name: text(formData, "name"), email: text(formData, "email") };
  if (!(await rateLimit("register", await ipKey(values.email)))) return { error: RATE_LIMITED, values };

  const parsed = registerSchema.safeParse({
    ...values,
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
    acceptTerms: formData.get("acceptTerms") ?? undefined,
    deviceId: text(formData, "deviceId"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const { name, email, password, deviceId } = parsed.data;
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

  // The account exists from here: a failed email must not block it (the banner can resend)
  try {
    await startEmailVerification(email);
  } catch (error) {
    console.error("[register] verification email failed", error);
  }

  try {
    // From a faculty landing page: that faculty's subscription page (unknown slugs → the picker)
    const slug = text(formData, "faculty");
    const faculty = isValidFacultySlug(slug) ? await getFacultyBySlug(slug) : null;
    const redirectTo = afterRegisterPath(faculty?.isActive ? faculty.slug : null);
    await signIn("credentials", { email, password, deviceId, redirectTo });
  } catch (error) {
    return { error: loginErrorMessage(error), values };
  }
  return {};
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  if (!(await rateLimit("forgot-password", await ipKey(values.email)))) return { error: RATE_LIMITED, values };

  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  try {
    await requestPasswordReset(parsed.data.email);
  } catch (error) {
    // Same answer either way: no account enumeration
    console.error("[forgot-password] failed", error);
  }
  return { message: "Si un compte existe avec cet email, tu vas recevoir un lien." };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    token: text(formData, "token"),
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  let status;
  try {
    status = await resetPassword(parsed.data.token, parsed.data.password);
  } catch (error) {
    console.error("[reset-password] failed", error);
    return { error: "La réinitialisation a échoué. Réessaie." };
  }
  if (status === "expired") return { error: "Ce lien a expiré. Demande un nouveau lien." };
  if (status !== "valid") return { error: "Ce lien n'est plus valable. Demande un nouveau lien." };
  redirect("/login?reset=1");
}

export async function resendVerificationAction(): Promise<FormState> {
  const user = await requireUser();
  if (!(await rateLimit("resend-verification", user.id))) return { error: RATE_LIMITED };
  try {
    const result = await resendEmailVerification(user.id);
    if (result === "too_soon") return { error: "Attends une minute avant de renvoyer l'email." };
    if (result === "already_verified") return { message: "Ton email est déjà confirmé." };
    return { message: "Email envoyé. Vérifie ta boîte de réception." };
  } catch (error) {
    console.error("[resend-verification] failed", error);
    return { error: "L'envoi a échoué. Réessaie." };
  }
}

export async function signOutAction(): Promise<void> {
  const user = await getSessionUser();
  // Frees this device's slot before the session cookie is cleared
  if (user?.deviceId) await removeDeviceById(user.id, user.deviceId);
  await signOut({ redirectTo: "/login" });
}

export async function removeDeviceAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const removed = await removeDevice(user.id, text(formData, "id"));
  if (removed && removed === user.deviceId) {
    await signOut({ redirectTo: "/login" });
    return;
  }
  revalidatePath("/settings/devices");
}
