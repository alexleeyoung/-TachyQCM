import "server-only";

import { Resend } from "resend";

import { deName } from "@/lib/faculty/labels";
import { facultyPath } from "@/lib/faculty/paths";

const apiKey = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM || "TachyQCM <onboarding@resend.dev>";
const resend = apiKey ? new Resend(apiKey) : null;

export function appUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

function layout(title: string, body: string, cta?: { label: string; url: string }): string {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${cta.url}" style="background:#dc2626;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${cta.label}</a></p>
       <p style="font-size:13px;color:#6b7280">Si le bouton ne marche pas, copie ce lien :<br><a href="${cta.url}" style="color:#6b7280;word-break:break-all">${cta.url}</a></p>`
    : "";
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#111827">
    <p style="font-size:20px;font-weight:700;margin:0 0 20px">Tachy<span style="color:#dc2626">QCM</span></p>
    <h1 style="font-size:18px;margin:0 0 12px">${title}</h1>
    ${body}${button}
    <p style="font-size:12px;color:#9ca3af;margin-top:32px">Tu reçois cet email parce qu'une action a été faite sur ton compte TachyQCM. Si ce n'est pas toi, ignore-le.</p>
  </div>`;
}

/** False when Resend refused the email (logged); true when sent, or printed in development without a key. */
async function send(to: string, subject: string, html: string, devLink?: string): Promise<boolean> {
  if (!resend) {
    // No key yet: development prints the link so the flow can still be tested (never in production logs)
    const link = devLink && process.env.NODE_ENV !== "production" ? ` Link: ${devLink}` : "";
    console.warn(`[email] RESEND_API_KEY not set. "${subject}" to ${to} not sent.${link}`);
    return process.env.NODE_ENV !== "production";
  }
  try {
    const { error } = await resend.emails.send({ from, to, subject, html });
    if (!error) return true;
    console.error(`[email] "${subject}" to ${to} failed:`, error.message);
  } catch (error) {
    console.error(`[email] "${subject}" to ${to} failed:`, error);
  }
  return false;
}

/** `next`: where the student goes once confirmed (a same-origin path, checked again on the page). */
export async function sendVerificationEmail(to: string, token: string, next?: string): Promise<boolean> {
  const query = new URLSearchParams({ token });
  if (next) query.set("next", next);
  const url = appUrl(`/verify-email?${query.toString()}`);
  return send(
    to,
    "Confirme ton adresse email",
    layout(
      "Confirme ton adresse email",
      "<p>Bienvenue sur TachyQCM ! Clique sur le bouton ci-dessous pour confirmer ton adresse et accéder à ton espace. Le lien est valable 24 heures.</p>",
      { label: "Confirmer mon email", url },
    ),
    url,
  );
}

/** `setup`: a Google account creating its first password from /settings/password. */
export async function sendPasswordResetEmail(to: string, token: string, kind: "reset" | "setup" = "reset"): Promise<void> {
  const url = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
  const setup = kind === "setup";
  const title = setup ? "Crée ton mot de passe" : "Réinitialise ton mot de passe";
  await send(
    to,
    title,
    layout(
      title,
      `<p>${setup ? "Tu as demandé à ajouter un mot de passe à ton compte, en plus de Google." : "Tu as demandé un nouveau mot de passe."} Le lien est valable <strong>1 heure</strong> et ne sert qu'une fois ; seul le dernier lien demandé fonctionne.</p><p>Après le changement, tu devras te reconnecter.</p><p style="font-size:13px;color:#6b7280">Tu n'as rien demandé ? Ignore cet email : ton mot de passe ne change pas.</p>`,
      { label: setup ? "Créer mon mot de passe" : "Choisir un nouveau mot de passe", url },
    ),
    url,
  );
}

/** P4: after a reset or a change in the settings. */
export async function sendPasswordChangedEmail(to: string, when: Date): Promise<void> {
  const url = appUrl("/forgot-password");
  const at = new Intl.DateTimeFormat("fr-DZ", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Algiers" }).format(when);
  await send(
    to,
    "Ton mot de passe a été modifié",
    layout(
      "Ton mot de passe a été modifié",
      `<p>Le mot de passe de ton compte TachyQCM a été modifié le <strong>${at}</strong>.</p><p>Si c'est toi, tu n'as rien à faire. Sinon, choisis tout de suite un nouveau mot de passe avec le bouton ci-dessous.</p>`,
      { label: "Ce n'était pas moi", url },
    ),
  );
}

function frenchDate(date: Date): string {
  return new Intl.DateTimeFormat("fr-DZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Algiers" }).format(date);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function sendReceiptApprovedEmail(to: string, yearName: string, expiresAt: Date, facultySlug: string): Promise<void> {
  const url = appUrl(facultyPath(facultySlug, "/dashboard"));
  await send(
    to,
    `${yearName} activée`,
    layout(
      "Ton reçu a été validé 🎉",
      `<p>Ton paiement pour <strong>${escapeHtml(yearName)}</strong> est confirmé. Ton accès est actif jusqu'au <strong>${frenchDate(expiresAt)}</strong>.</p>`,
      { label: "Commencer à réviser", url },
    ),
  );
}

export async function sendReceiptRejectedEmail(to: string, yearName: string, reason: string, facultySlug: string): Promise<void> {
  const url = appUrl(facultyPath(facultySlug, "/subscription"));
  await send(
    to,
    "Ton reçu n'a pas pu être validé",
    layout(
      "Ton reçu n'a pas pu être validé",
      `<p>Ton reçu pour <strong>${escapeHtml(yearName)}</strong> a été refusé.</p><p>Motif : ${escapeHtml(reason)}</p><p>Tu peux envoyer un nouveau reçu depuis ta page Abonnement.</p>`,
      { label: "Envoyer un nouveau reçu", url },
    ),
  );
}

/** Reports inbox (G3): a question the student reported was corrected. */
export async function sendReportFixedEmail(to: string, questionLabel: string, facultyName: string, facultySlug: string): Promise<void> {
  const url = appUrl(facultyPath(facultySlug, "/dashboard"));
  await send(
    to,
    "Merci ! La question que tu as signalée a été corrigée",
    layout(
      "Merci pour ton signalement 🙏",
      `<p>La question que tu as signalée (<strong>${escapeHtml(questionLabel)}</strong>, faculté ${escapeHtml(deName(facultyName))}) a été vérifiée et corrigée.</p><p>Grâce à toi, tous les étudiants révisent avec la bonne correction.</p>`,
      { label: "Continuer à réviser", url },
    ),
  );
}

/** Faculty transfer (I5): "Ton abonnement 3A a été transféré vers Oran". */
export async function sendSubscriptionTransferredEmail(
  to: string,
  level: string,
  facultyName: string,
  facultySlug: string,
  expiresAt: Date,
): Promise<void> {
  const url = appUrl(facultyPath(facultySlug, "/dashboard"));
  const subject = `Ton abonnement ${level} a été transféré vers ${facultyName}`;
  await send(
    to,
    subject,
    layout(
      escapeHtml(subject),
      `<p>Ton accès <strong>${escapeHtml(level)}</strong> continue à <strong>${escapeHtml(facultyName)}</strong> jusqu'au <strong>${frenchDate(expiresAt)}</strong>, sans perdre de jours.</p><p>Tes sessions de l'ancienne faculté restent visibles (statistiques et réponses gardées), mais elles sont verrouillées.</p>`,
      { label: `Aller à ${escapeHtml(facultyName)}`, url },
    ),
  );
}

/** Subject and HTML of the "faculty is open" email (also shown to the admin before sending). */
export function facultyOpenEmail(facultyName: string, facultySlug: string): { subject: string; html: string; text: string; url: string } {
  const url = appUrl(facultyPath(facultySlug));
  const where = deName(facultyName);
  const subject = `La faculté ${where} est ouverte sur TachyQCM`;
  const text = `Tu nous avais demandé de te prévenir : les annales de la faculté ${where} sont maintenant sur TachyQCM, classées par module et par cours, avec les corrections.`;
  const html = layout(
    `La faculté ${escapeHtml(where)} est ouverte 🎉`,
    `<p>${escapeHtml(text)}</p><p style="font-size:13px;color:#6b7280">Tu ne recevras pas d'autre email à ce sujet.</p>`,
    { label: `Découvrir ${escapeHtml(facultyName)}`, url },
  );
  return { subject, html, text, url };
}

/**
 * "Prévenir" (decision A7). Unlike the other emails, a failure throws: the caller stops
 * its loop there and the person stays "not notified" for the next run.
 */
export async function sendFacultyOpenEmail(to: string, facultyName: string, facultySlug: string): Promise<void> {
  const { subject, html, url } = facultyOpenEmail(facultyName, facultySlug);
  if (!resend) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set.");
    console.warn(`[email] RESEND_API_KEY not set. "${subject}" to ${to} not sent. Link: ${url}`);
    return;
  }
  const { error } = await resend.emails.send({ from, to, subject, html });
  if (error) throw new Error(`"${subject}" to ${to} failed: ${error.message}`);
}

export async function sendGoogleOnlyEmail(to: string): Promise<void> {
  const url = appUrl("/login");
  await send(
    to,
    "Connexion à TachyQCM",
    layout(
      "Ton compte utilise Google",
      "<p>Ton compte TachyQCM n'a pas de mot de passe : il est relié à Google. Sur la page de connexion, clique sur « Continuer avec Google ».</p>",
      { label: "Aller à la connexion", url },
    ),
    url,
  );
}
