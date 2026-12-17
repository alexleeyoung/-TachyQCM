// Payment success: pure rules shared by the service, the success popup, the bell and the tests.

import { deName } from "@/lib/faculty/labels";
import { facultyPath } from "@/lib/faculty/paths";
import { formatDate } from "@/lib/format";
import type { ActivationKind, ActivationSource, ActivationView } from "@/types/activation";

/** Kinds that open the success popup. */
export const ACTIVATION_KINDS = ["SUBSCRIPTION_ACTIVATED", "SUBSCRIPTION_GIFTED", "SUBSCRIPTION_TRANSFERRED"] as const satisfies readonly ActivationKind[];
/** Account kinds: never turned off, not in the settings page (P7). */
export const ACCOUNT_KINDS = [...ACTIVATION_KINDS, "RECEIPT_REJECTED"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** Activations shown in one popup, then "+ n autres". */
export const POPUP_MAX = 3;
/** A period starting this long after its creation is a renewal (starts at the current expiry). */
export const RENEWAL_MARGIN_MS = 60 * 1000;

export function isActivationKind(kind: string): kind is ActivationKind {
  return (ACTIVATION_KINDS as readonly string[]).includes(kind);
}

export function isAccountKind(kind: string): kind is AccountKind {
  return (ACCOUNT_KINDS as readonly string[]).includes(kind);
}

export function isRenewal(startsAt: Date, createdAt: Date): boolean {
  return startsAt.getTime() - createdAt.getTime() > RENEWAL_MARGIN_MS;
}

/** The kind of notification a new period gets. */
export function activationKindFor(source: ActivationSource, transfer = false): ActivationKind {
  if (transfer) return "SUBSCRIPTION_TRANSFERRED";
  return source === "ADMIN_GRANT" ? "SUBSCRIPTION_GIFTED" : "SUBSCRIPTION_ACTIVATED";
}

/** "3ème année · Alger" */
export function activationLevel(v: Pick<ActivationView, "levelName" | "facultyName">): string {
  return `${v.levelName} · ${v.facultyName}`;
}

/** Title of the popup for one activation. */
export function activationTitle(v: Pick<ActivationView, "kind" | "source" | "renewal">): string {
  if (v.kind === "SUBSCRIPTION_GIFTED") return "Un cadeau de l'équipe !";
  if (v.kind === "SUBSCRIPTION_TRANSFERRED") return "Abonnement transféré";
  if (v.renewal) return "Abonnement prolongé !";
  return v.source === "CODE" ? "Code activé !" : "Paiement confirmé !";
}

/** Title of the popup (several activations: one shared title, P3). */
export function popupTitle(items: Pick<ActivationView, "kind" | "source" | "renewal">[]): string {
  return items.length > 1 ? "Tes abonnements sont actifs !" : activationTitle(items[0]);
}

/** "Actif jusqu'au 17 déc. 2027", or the renewal sentence (P5). */
export function activationDates(v: Pick<ActivationView, "startsAt" | "expiresAt" | "renewal">): string {
  const until = formatDate(v.expiresAt);
  return v.renewal ? `Ta nouvelle période commence le ${formatDate(v.startsAt)} et va jusqu'au ${until}.` : `Actif jusqu'au ${until}.`;
}

/** How it was activated, in one muted line. */
export function activationSourceText(v: Pick<ActivationView, "kind" | "source" | "code" | "fromFaculty">): string {
  if (v.kind === "SUBSCRIPTION_TRANSFERRED") return v.fromFaculty ? `Transféré depuis ${v.fromFaculty}` : "Transféré par l'équipe TachyQCM";
  if (v.kind === "SUBSCRIPTION_GIFTED") return "Offert par l'équipe TachyQCM";
  if (v.source === "CODE") return v.code ? `Activé avec le code ${v.code}` : "Activé avec un code";
  if (v.source === "PAYMENT") return "Paiement en ligne confirmé";
  return "Reçu vérifié par l'équipe";
}

/** "la 3ème année" / "le Résidanat" */
function theLevel(v: Pick<ActivationView, "levelName" | "unlocksAllYears">): string {
  return v.unlocksAllYears ? "le Résidanat" : `la ${v.levelName}`;
}

/** "Inclut aussi les 6 années d'Alger" (Résidanat only). */
export function residanatLine(v: Pick<ActivationView, "unlocksAllYears" | "facultyName">): string | null {
  return v.unlocksAllYears ? `Inclut aussi les 6 années ${deName(v.facultyName)}` : null;
}

/** "Ouvre aussi la 3ème année dans 2 autres facultés" (visits). */
export function visitLine(v: Pick<ActivationView, "visitFaculties" | "levelName" | "unlocksAllYears">): string | null {
  if (v.visitFaculties <= 0) return null;
  const n = v.visitFaculties;
  return `Ouvre aussi ${theLevel(v)} dans ${n} ${n > 1 ? "autres facultés" : "autre faculté"}`;
}

/** "+ 2 autres" when some activations are not shown. */
export function pendingSummary(shown: number, total: number): string | null {
  const rest = total - shown;
  if (rest <= 0) return null;
  return `+ ${rest} ${rest > 1 ? "autres" : "autre"}`;
}

/** Where "Commencer à réviser" goes: the activation's faculty dashboard on its level. */
export function activationTarget(v: Pick<ActivationView, "facultySlug" | "levelSlug">): string {
  return `${facultyPath(v.facultySlug, "/dashboard")}?year=${encodeURIComponent(v.levelSlug)}`;
}

/** Button text: "Commencer à réviser", or "Aller à Oran" when the activation is in another faculty. */
export function activationButton(v: Pick<ActivationView, "facultySlug" | "facultyName">, currentFacultySlug: string | null): string {
  return currentFacultySlug && currentFacultySlug !== v.facultySlug ? `Aller à ${v.facultyName}` : "Commencer à réviser";
}

// ------------------------------------------------------------
// Bell
// ------------------------------------------------------------

export interface AccountTextInput {
  kind: AccountKind;
  source: ActivationSource | null;
  levelName: string;
  facultyName: string;
  /** ISO; null for a rejected receipt. */
  expiresAt: string | null;
  renewal: boolean;
  fromFaculty: string | null;
  reason: string | null;
}

/** The bell sentence of an account notification. */
export function accountNotificationText(n: AccountTextInput): string {
  const level = activationLevel(n);
  const until = n.expiresAt ? formatDate(n.expiresAt) : "";
  const state = n.renewal ? `est prolongée jusqu'au ${until}` : `est active jusqu'au ${until}`;
  switch (n.kind) {
    case "RECEIPT_REJECTED":
      return `Ton reçu pour ${level} a été refusé${n.reason ? ` : ${n.reason}` : ""}`;
    case "SUBSCRIPTION_GIFTED":
      return `L'équipe TachyQCM t'a offert ${level} jusqu'au ${until}`;
    case "SUBSCRIPTION_TRANSFERRED":
      return n.fromFaculty
        ? `Ton abonnement ${n.levelName} a été transféré ${deName(n.fromFaculty)} à ${n.facultyName}, jusqu'au ${until}`
        : `Ton abonnement a été transféré : ${level} jusqu'au ${until}`;
    case "SUBSCRIPTION_ACTIVATED":
      if (n.source === "CODE") return `Code activé : ${level} ${state}`;
      if (n.source === "RECEIPT") return `Ton reçu a été validé : ${level} ${state}`;
      return `Paiement confirmé : ${level} ${state}`;
  }
}

/** Where an account notification opens. */
export function accountNotificationHref(kind: AccountKind, facultySlug: string, levelSlug: string): string {
  return kind === "RECEIPT_REJECTED" ? `${facultyPath(facultySlug, "/subscription")}#requests` : activationTarget({ facultySlug, levelSlug });
}
