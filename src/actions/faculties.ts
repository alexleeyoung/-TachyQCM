"use server";

import { cookies, headers } from "next/headers";

import { FACULTY_COOKIE, FACULTY_COOKIE_MAX_AGE } from "@/lib/faculty/paths";
import { facultyInterestSchema, facultySlugSchema } from "@/lib/validations/faculty";
import { getSessionUser } from "@/server/auth";
import { getFacultyBySlug, registerFacultyInterest, rememberLastFaculty } from "@/server/faculties";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { touchFacultyVisit } from "@/server/dashboard";

export interface InterestState {
  success?: boolean;
  error?: string;
}

/**
 * Called once when the student enters a faculty other than the remembered one:
 * sets the `tq_faculty` cookie and, when logged in, `User.lastFacultyId`.
 */
export async function rememberFacultyAction(slug: unknown): Promise<void> {
  const parsed = facultySlugSchema.safeParse(slug);
  if (!parsed.success) return;
  const faculty = await getFacultyBySlug(parsed.data);
  if (!faculty?.isActive) return;

  const [cookieStore, user] = await Promise.all([cookies(), getSessionUser()]);
  cookieStore.set(FACULTY_COOKIE, faculty.slug, { path: "/", maxAge: FACULTY_COOKIE_MAX_AGE, sameSite: "lax" });
  if (user) {
    try {
      await rememberLastFaculty(user.id, faculty.id);
    } catch (error) {
      console.error("[remember-faculty] failed", error);
    }
  }
}

/** "Me prévenir" on a faculty that isn't open yet. */
export async function registerInterestAction(_prev: InterestState, formData: FormData): Promise<InterestState> {
  const parsed = facultyInterestSchema.safeParse({
    faculty: formData.get("faculty"),
    email: formData.get("email"),
    website: formData.get("website") ?? undefined,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    // A filled honeypot looks like a success: nothing tells a bot it was caught
    if (issue?.path[0] === "website") return { success: true };
    return { error: issue?.message ?? "Formulaire invalide." };
  }

  if (!(await rateLimit("faculty-interest", clientIp(await headers())))) {
    return { error: "Trop de demandes. Réessaie dans une heure." };
  }

  const faculty = await getFacultyBySlug(parsed.data.faculty);
  if (!faculty?.isActive) return { error: "Faculté inconnue." };

  try {
    const user = await getSessionUser();
    await registerFacultyInterest(faculty.id, parsed.data.email, user?.id ?? null);
  } catch (error) {
    console.error("[faculty-interest] failed", error);
    return { error: "L'enregistrement a échoué. Réessaie." };
  }
  return { success: true };
}

/**
 * "Nouveau à …" banner closed (×) or "Voir" clicked: the exams it listed are seen.
 * The faculty comes from the URL slug, resolved on the server.
 */
export async function dismissNewExamsAction(slug: unknown): Promise<void> {
  const parsed = facultySlugSchema.safeParse(slug);
  if (!parsed.success) return;
  const [faculty, user] = await Promise.all([getFacultyBySlug(parsed.data), getSessionUser()]);
  if (!faculty || !user) return;
  try {
    await touchFacultyVisit(user.id, faculty.id);
  } catch (error) {
    console.error("[dismiss-new-exams] failed", error);
  }
}
