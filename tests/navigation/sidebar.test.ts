import { describe, expect, it } from "vitest";

import {
  EXAM_SESSIONS_NAV,
  MAIN_NAV,
  NAV_SECTIONS,
  QUESTION_SESSIONS_NAV,
  isNavItemActive,
  type NavItem,
} from "@/lib/navigation";
import { yearCardLine, yearMenuLine } from "@/lib/years";
import type { ShellSubscription, ShellYear } from "@/types/dashboard";

const pathOf = (href: string) => `/alger${href}`;
const byLabel = (label: string) => MAIN_NAV.find((i) => i.label === label) as NavItem;

describe("student sidebar nav", () => {
  it("groups the items under 'Étude' and 'Autres', without 'Mes sessions'", () => {
    const sections = NAV_SECTIONS.map((s) => [s.title, s.items.map((i) => i.label)]);
    expect(sections).toEqual([
      [undefined, ["Tableau de bord"]],
      ["Étude", ["Sessions par questions", "Sessions par examen", "Favoris", "Statistiques", "ECOS", "Flashcards"]],
      ["Autres", ["Mes commentaires", "Abonnement"]],
    ]);
    expect(MAIN_NAV.map((i) => i.label)).not.toContain("Mes sessions");
    expect(MAIN_NAV.some((i) => i.href === "/sessions")).toBe(false);
  });

  it("gives each menu a new session link and a history", () => {
    expect(byLabel("Sessions par questions").children).toBe(QUESTION_SESSIONS_NAV);
    expect(byLabel("Sessions par examen").children).toBe(EXAM_SESSIONS_NAV);
    for (const [menu, href] of [
      [QUESTION_SESSIONS_NAV, "/sessions/new/qcm"],
      [EXAM_SESSIONS_NAV, "/sessions/new/exam"],
    ] as const) {
      expect(menu[0]).toMatchObject({ label: "Nouvelle session", href });
      expect(menu[0].soon).toBeFalsy();
      expect(menu[0].ariaLabel).toBeTruthy();
      expect(menu[1].label).toBe("Anciennes sessions");
    }
    // Both histories are built
    expect(QUESTION_SESSIONS_NAV[1]).toMatchObject({ href: "/sessions/qcm" });
    expect(QUESTION_SESSIONS_NAV[1].soon).toBeFalsy();
    expect(EXAM_SESSIONS_NAV[1]).toMatchObject({ href: "/sessions/exam" });
    expect(EXAM_SESSIONS_NAV[1].soon).toBeFalsy();
    expect(QUESTION_SESSIONS_NAV[1].ariaLabel).not.toBe(EXAM_SESSIONS_NAV[1].ariaLabel);
    expect(QUESTION_SESSIONS_NAV[0].ariaLabel).not.toBe(EXAM_SESSIONS_NAV[0].ariaLabel);
    expect(byLabel("Flashcards").soon).toBe(true);
    expect(byLabel("ECOS").soon).toBe(true);
  });

  it("lights only the menu of the builder being shown", () => {
    const questions = byLabel("Sessions par questions");
    const exams = byLabel("Sessions par examen");
    expect(isNavItemActive("/alger/sessions/new/qcm", questions, pathOf)).toBe(true);
    expect(isNavItemActive("/alger/sessions/new/qcm", exams, pathOf)).toBe(false);
    expect(isNavItemActive("/alger/sessions/new/exam", exams, pathOf)).toBe(true);
    expect(isNavItemActive("/alger/sessions/new/exam", questions, pathOf)).toBe(false);
  });

  it("lights 'Sessions par questions' and its history on the history page", () => {
    expect(isNavItemActive("/alger/sessions/qcm", byLabel("Sessions par questions"), pathOf)).toBe(true);
    expect(isNavItemActive("/alger/sessions/qcm", QUESTION_SESSIONS_NAV[1], pathOf)).toBe(true);
    expect(isNavItemActive("/alger/sessions/qcm", QUESTION_SESSIONS_NAV[0], pathOf)).toBe(false);
    expect(isNavItemActive("/alger/sessions/qcm", byLabel("Sessions par examen"), pathOf)).toBe(false);
  });

  it("lights 'Sessions par examen' and its history on the exam history page", () => {
    expect(isNavItemActive("/alger/sessions/exam", byLabel("Sessions par examen"), pathOf)).toBe(true);
    expect(isNavItemActive("/alger/sessions/exam", EXAM_SESSIONS_NAV[1], pathOf)).toBe(true);
    expect(isNavItemActive("/alger/sessions/exam", EXAM_SESSIONS_NAV[0], pathOf)).toBe(false);
    expect(isNavItemActive("/alger/sessions/exam", byLabel("Sessions par questions"), pathOf)).toBe(false);
  });

  it("never lights a 'Bientôt' item", () => {
    const soon = { ...byLabel("Flashcards"), href: "/sessions/new/qcm" };
    expect(isNavItemActive("/alger/sessions/new/qcm", soon, pathOf)).toBe(false);
  });

  it("keeps every 'Bientôt' item after the working links of its section", () => {
    for (const section of NAV_SECTIONS) {
      const firstSoon = section.items.findIndex((i) => i.soon);
      if (firstSoon >= 0) expect(section.items.slice(firstSoon).every((i) => i.soon)).toBe(true);
    }
  });

  it("lights 'Statistiques' in Étude on the statistics page", () => {
    expect(isNavItemActive("/alger/statistics", byLabel("Statistiques"), pathOf)).toBe(true);
  });
});

function sub(over: Partial<ShellSubscription> = {}): ShellSubscription {
  return {
    id: "s",
    facultyYearId: "alg-3a",
    unlocksAllYears: false,
    yearName: "3ème année",
    expiresAt: "2027-02-17T10:00:00.000Z",
    daysLeft: 63,
    via: "direct",
    fromLabel: null,
    fromFacultySlug: null,
    fromLevelSlug: null,
    ...over,
  };
}

describe("sidebar year card", () => {
  it("shows the expiry of a direct subscription", () => {
    expect(yearCardLine(sub(), false)).toBe("expire le 17/02/2027");
  });

  it("shows where a visited year comes from", () => {
    expect(yearCardLine(sub({ via: "visit", fromLabel: "3A · Alger" }), false)).toBe("Accès via 3A · Alger · jusqu'au 17/02/2027");
  });

  it("says 'Accès équipe' for staff without a subscription, nothing for a student", () => {
    expect(yearCardLine(undefined, true)).toBe("Accès équipe");
    expect(yearCardLine(undefined, false)).toBeNull();
  });

  it("gives each menu year its own line", () => {
    const y3: ShellYear = { id: "alg-3a", slug: "3a", name: "3ème année", visitFrom: null };
    const y4: ShellYear = { id: "alg-4a", slug: "4a", name: "4ème année", visitFrom: "Oran" };
    const y5: ShellYear = { id: "alg-5a", slug: "5a", name: "5ème année", visitFrom: null };
    expect(yearMenuLine(y3, [sub()])).toBe("expire le 17/02/2027");
    expect(yearMenuLine(y4, [sub()])).toBe("via Oran");
    expect(yearMenuLine(y5, [sub()])).toBeNull();
    // Résidanat opens every year of its faculty: its expiry shows
    expect(yearMenuLine(y5, [sub({ facultyYearId: "alg-res", unlocksAllYears: true })])).toBe("expire le 17/02/2027");
  });
});
