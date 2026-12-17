import { describe, expect, it } from "vitest";

import { NOTIFICATION_KINDS } from "@/lib/notifications/rules";
import {
  accountNotificationHref,
  accountNotificationText,
  activationButton,
  activationDates,
  activationKindFor,
  activationSourceText,
  activationTarget,
  activationTitle,
  isAccountKind,
  isActivationKind,
  isRenewal,
  pendingSummary,
  popupTitle,
  residanatLine,
  visitLine,
} from "@/lib/notifications/subscription";
import type { ActivationView } from "@/types/activation";

const base: ActivationView = {
  id: "n1",
  kind: "SUBSCRIPTION_ACTIVATED",
  source: "RECEIPT",
  levelName: "3ème année",
  levelSlug: "3a",
  facultyName: "Alger",
  facultySlug: "alger",
  facultyColor: "red",
  unlocksAllYears: false,
  startsAt: "2026-12-17T10:00:00.000Z",
  expiresAt: "2027-12-17T10:00:00.000Z",
  renewal: false,
  visitFaculties: 2,
  code: null,
  fromFaculty: null,
};

describe("kinds", () => {
  it("separates account kinds from comment kinds", () => {
    expect(isActivationKind("SUBSCRIPTION_GIFTED")).toBe(true);
    expect(isActivationKind("RECEIPT_REJECTED")).toBe(false);
    expect(isAccountKind("RECEIPT_REJECTED")).toBe(true);
    expect(isAccountKind("COMMENT_UPVOTE")).toBe(false);
    // P7: never in the settings page
    expect(NOTIFICATION_KINDS.some((k) => isAccountKind(k))).toBe(false);
  });

  it("picks the kind from the source", () => {
    expect(activationKindFor("CODE")).toBe("SUBSCRIPTION_ACTIVATED");
    expect(activationKindFor("RECEIPT")).toBe("SUBSCRIPTION_ACTIVATED");
    expect(activationKindFor("ADMIN_GRANT")).toBe("SUBSCRIPTION_GIFTED");
    expect(activationKindFor("ADMIN_GRANT", true)).toBe("SUBSCRIPTION_TRANSFERRED");
  });

  it("detects a renewal (period starting after its creation)", () => {
    const created = new Date("2026-12-17T10:00:00Z");
    expect(isRenewal(created, created)).toBe(false);
    expect(isRenewal(new Date("2026-12-17T10:00:30Z"), created)).toBe(false);
    expect(isRenewal(new Date("2027-03-01T00:00:00Z"), created)).toBe(true);
  });
});

describe("popup texts", () => {
  it("titles by kind, source and renewal", () => {
    expect(activationTitle(base)).toBe("Paiement confirmé !");
    expect(activationTitle({ ...base, source: "CODE" })).toBe("Code activé !");
    expect(activationTitle({ ...base, renewal: true })).toBe("Abonnement prolongé !");
    expect(activationTitle({ ...base, kind: "SUBSCRIPTION_GIFTED", source: "ADMIN_GRANT" })).toBe("Un cadeau de l'équipe !");
    expect(activationTitle({ ...base, kind: "SUBSCRIPTION_TRANSFERRED", source: "ADMIN_GRANT" })).toBe("Abonnement transféré");
    expect(popupTitle([base, base])).toBe("Tes abonnements sont actifs !");
  });

  it("says the dates, with the renewal sentence", () => {
    expect(activationDates(base)).toMatch(/^Actif jusqu'au .*2027\.$/);
    expect(activationDates({ ...base, renewal: true, startsAt: "2027-03-01T10:00:00.000Z", expiresAt: "2028-03-01T10:00:00.000Z" })).toMatch(
      /^Ta nouvelle période commence le .*2027 et va jusqu'au .*2028\.$/,
    );
  });

  it("says how it was activated", () => {
    expect(activationSourceText({ ...base, source: "CODE", code: "TQ-ALG-7K2P-9XWD" })).toBe("Activé avec le code TQ-ALG-7K2P-9XWD");
    expect(activationSourceText(base)).toBe("Reçu vérifié par l'équipe");
    expect(activationSourceText({ ...base, source: "PAYMENT" })).toBe("Paiement en ligne confirmé");
    expect(activationSourceText({ ...base, kind: "SUBSCRIPTION_GIFTED" })).toBe("Offert par l'équipe TachyQCM");
    expect(activationSourceText({ ...base, kind: "SUBSCRIPTION_TRANSFERRED", fromFaculty: "Oran" })).toBe("Transféré depuis Oran");
  });

  it("adds the Résidanat and visit lines", () => {
    expect(residanatLine(base)).toBeNull();
    expect(residanatLine({ ...base, unlocksAllYears: true })).toBe("Inclut aussi les 6 années d'Alger");
    expect(visitLine(base)).toBe("Ouvre aussi la 3ème année dans 2 autres facultés");
    expect(visitLine({ ...base, visitFaculties: 1, unlocksAllYears: true, levelName: "Résidanat" })).toBe("Ouvre aussi le Résidanat dans 1 autre faculté");
    expect(visitLine({ ...base, visitFaculties: 0 })).toBeNull();
  });

  it("counts the activations not shown", () => {
    expect(pendingSummary(3, 3)).toBeNull();
    expect(pendingSummary(3, 4)).toBe("+ 1 autre");
    expect(pendingSummary(3, 6)).toBe("+ 3 autres");
  });

  it("goes to the activation's dashboard and names another faculty", () => {
    expect(activationTarget(base)).toBe("/alger/dashboard?year=3a");
    expect(activationButton(base, "alger")).toBe("Commencer à réviser");
    expect(activationButton(base, "oran")).toBe("Aller à Alger");
  });
});

describe("bell texts", () => {
  const input = { source: "RECEIPT" as const, levelName: "3ème année", facultyName: "Alger", expiresAt: base.expiresAt, renewal: false, fromFaculty: null, reason: null };

  it("one sentence per kind and source", () => {
    expect(accountNotificationText({ ...input, kind: "SUBSCRIPTION_ACTIVATED" })).toMatch(/^Ton reçu a été validé : 3ème année · Alger est active jusqu'au /);
    expect(accountNotificationText({ ...input, kind: "SUBSCRIPTION_ACTIVATED", source: "CODE" })).toMatch(/^Code activé : /);
    expect(accountNotificationText({ ...input, kind: "SUBSCRIPTION_ACTIVATED", renewal: true })).toMatch(/est prolongée jusqu'au /);
    expect(accountNotificationText({ ...input, kind: "SUBSCRIPTION_GIFTED" })).toMatch(/^L'équipe TachyQCM t'a offert 3ème année · Alger jusqu'au /);
    expect(accountNotificationText({ ...input, kind: "SUBSCRIPTION_TRANSFERRED", fromFaculty: "Oran" })).toMatch(
      /^Ton abonnement 3ème année a été transféré d'Oran à Alger, jusqu'au /,
    );
    expect(accountNotificationText({ ...input, kind: "RECEIPT_REJECTED", expiresAt: null, reason: "Photo illisible" })).toBe(
      "Ton reçu pour 3ème année · Alger a été refusé : Photo illisible",
    );
  });

  it("links to the dashboard, or the receipts for a rejection", () => {
    expect(accountNotificationHref("SUBSCRIPTION_ACTIVATED", "alger", "3a")).toBe("/alger/dashboard?year=3a");
    expect(accountNotificationHref("RECEIPT_REJECTED", "alger", "3a")).toBe("/alger/subscription#requests");
  });
});
