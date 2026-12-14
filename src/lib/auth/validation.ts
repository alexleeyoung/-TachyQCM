import { z } from "zod";

// Zod schemas for every auth form. Messages are in French: they are shown under the fields.

const email = z
  .string({ error: "L'email est requis." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Adresse email invalide." }));

const newPassword = z
  .string({ error: "Le mot de passe est requis." })
  .min(8, { error: "Au moins 8 caractères." })
  .max(128, { error: "128 caractères maximum." })
  .regex(/[A-Za-z]/, { error: "Au moins une lettre." })
  .regex(/\d/, { error: "Au moins un chiffre." });

export const loginSchema = z.object({
  email,
  password: z.string({ error: "Le mot de passe est requis." }).min(1, { error: "Le mot de passe est requis." }).max(128),
});

export const registerSchema = z
  .object({
    name: z
      .string({ error: "Le nom est requis." })
      .trim()
      .min(2, { error: "Au moins 2 caractères." })
      .max(80, { error: "80 caractères maximum." }),
    email,
    password: newPassword,
    confirmPassword: z.string({ error: "Confirme le mot de passe." }),
    acceptTerms: z.literal("on", { error: "Tu dois accepter les conditions d'utilisation." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    error: "Les mots de passe ne correspondent pas.",
  });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, { error: "Lien invalide." }).max(200),
    password: newPassword,
    confirmPassword: z.string({ error: "Confirme le mot de passe." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    error: "Les mots de passe ne correspondent pas.",
  });

/** /settings/password: the current password is checked on the server. */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: "Ton mot de passe actuel est requis." })
      .min(1, { error: "Ton mot de passe actuel est requis." })
      .max(128),
    password: newPassword,
    confirmPassword: z.string({ error: "Confirme le mot de passe." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    error: "Les mots de passe ne correspondent pas.",
  })
  .refine((d) => d.password !== d.currentPassword, {
    path: ["password"],
    error: "Choisis un mot de passe différent de l'actuel.",
  });

export type FieldErrors = Partial<Record<string, string[]>>;

/** First error message per field, from a failed safeParse. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}
