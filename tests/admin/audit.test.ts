import { describe, expect, it } from "vitest";

import {
  auditEntityLink,
  auditStateFromParams,
  collectAuditRefs,
  dayLabel,
  emptyNames,
  entityLogHref,
  formatCursor,
  groupByDay,
  pageOf,
  parseCursor,
  summarizeAudit,
} from "@/lib/admin/audit";
import { changedRows, diffObjects, formatAuditValue, wordDiff } from "@/lib/admin/audit-diff";
import { formatPrice } from "@/lib/format";
import type { AuditActionName, AuditNames, AuditRow } from "@/types/admin-audit";

function names(): AuditNames {
  const n = emptyNames();
  n.faculties = {
    alg: { name: "Alger", slug: "alger", color: "red" },
    ora: { name: "Oran", slug: "oran", color: "teal" },
    cst: { name: "Constantine", slug: "constantine", color: "violet" },
  };
  n.studyYears = { y3: { name: "3ème année", short: "3A" } };
  n.facultyYears = {
    fy3alg: { level: "3A", facultyId: "alg", facultyName: "Alger" },
    fy3ora: { level: "3A", facultyId: "ora", facultyName: "Oran" },
  };
  n.modules = { mod: { name: "Cardiologie", facultyYearId: "fy3ora" } };
  n.courses = { hta: { name: "HTA", moduleId: "mod" }, ic: { name: "Insuffisance cardiaque", moduleId: "mod" } };
  n.exams = { ex: { label: "Cardiologie 2024 · P2 · Externat", facultyId: "ora" } };
  n.questions = { q1: { excerpt: "Concernant l'insuffisance cardiaque gauche", examId: "ex", deleted: false } };
  n.users = { u1: { label: "Amine Benali", email: "amine@example.test" }, sub: { label: "Sara", email: "sara@example.test" } };
  n.subscriptions = { s1: { userId: "u1", facultyYearId: "fy3alg" } };
  n.proofs = { p1: { userId: "u1", facultyYearId: "fy3ora" } };
  return n;
}

function row(entityType: string, action: AuditActionName, before: unknown, after: unknown, extra: Partial<AuditRow> = {}): AuditRow {
  return { id: "a1", createdAt: "2026-12-08T10:00:00.000Z", actorId: "u0", action, entityType, entityId: "x", facultyId: null, before, after, ...extra };
}

describe("summaries", () => {
  const n = names();
  const say = (r: AuditRow) => summarizeAudit(r, n);

  it("questions", () => {
    expect(say(row("question", "PUBLISH", { status: "DRAFT" }, { status: "PUBLISHED" }, { entityId: "q1" }))).toBe(
      "a publié la question « Concernant l'insuffisance cardiaque gauche » (Cardiologie 2024 · P2 · Externat)",
    );
    expect(say(row("question", "UPDATE", { courseId: "hta" }, { courseId: "ic" }, { entityId: "q1" }))).toBe(
      "a changé le cours de la question « Concernant l'insuffisance cardiaque gauche » : HTA → Insuffisance cardiaque",
    );
    expect(say(row("question", "UPDATE", { status: "PUBLISHED" }, { status: "DRAFT" }, { entityId: "q1" }))).toContain("a repassé");
    expect(say(row("question", "UPDATE", { reviewNote: null }, { reviewNote: "Vérifie B" }, { entityId: "q1" }))).toContain("a renvoyé");
    expect(say(row("question", "UPDATE", { deleted: true }, { deleted: false }, { entityId: "q1" }))).toContain("a restauré");
    const options = (correct: string) => ["A", "B"].map((label) => ({ label, text: label, isCorrect: label === correct }));
    expect(say(row("question", "UPDATE", { statement: "x", options: options("A") }, { statement: "x", options: options("B") }, { entityId: "q1" }))).toMatch(
      /a modifié .* \(correction changée\)$/,
    );
    // A question gone from the database still reads from its snapshot
    expect(say(row("question", "CREATE", null, { statement: "Une question importée", examId: "ex" }, { entityId: "gone" }))).toBe(
      "a créé la question « Une question importée » (Cardiologie 2024 · P2 · Externat)",
    );
  });

  it("elides « de un » before a missing name", () => {
    expect(say(row("clinical_case", "DELETE", { examId: "nowhere" }, null))).toBe("a supprimé un cas clinique d'un examen supprimé");
  });

  it("faculties and faculty years", () => {
    expect(say(row("faculty", "UPDATE", { isActive: true }, { isActive: false }, { entityId: "cst" }))).toBe("a masqué Constantine");
    expect(say(row("faculty", "UPDATE", null, { interestsNotified: 34 }, { entityId: "cst" }))).toBe("a prévenu 34 personnes de l'ouverture de Constantine");
    expect(say(row("faculty", "UPDATE", null, { staffAdded: "sub" }, { entityId: "ora" }))).toBe("a ajouté Sara à l'équipe de Oran");
    expect(say(row("faculty_year", "CREATE", null, { facultyId: "cst", studyYearId: "y3", priceDzd: 4000 }, { entityId: "new" }))).toBe("a ouvert 3A à Constantine");
    expect(say(row("faculty_year", "UPDATE", { priceDzd: 4000, promoPriceDzd: null, promoEndsAt: null }, { priceDzd: 4500, promoPriceDzd: null, promoEndsAt: null }, { entityId: "fy3ora" }))).toBe(
      `a changé le prix de 3A · Oran : ${formatPrice(4000)} → ${formatPrice(4500)}`,
    );
    expect(
      say(row("faculty_year", "UPDATE", { priceDzd: 4000, promoPriceDzd: null, promoEndsAt: null }, { priceDzd: 4000, promoPriceDzd: 2000, promoEndsAt: "2027-01-31T23:00:00.000Z" }, { entityId: "fy3ora" })),
    ).toBe(`a mis le prix de lancement 3A · Oran : ${formatPrice(2000)} jusqu'au 31/01/2027`);
    expect(say(row("faculty_year", "UPDATE", null, { copiedFrom: "fy3alg", modules: 3, courses: 11 }, { entityId: "fy3ora" }))).toBe(
      "a copié 3 modules et 11 cours de Alger vers 3A · Oran",
    );
  });

  it("structure, codes, subscriptions, users", () => {
    expect(say(row("module", "UPDATE", { name: "Cardio" }, { name: "Cardiologie" }, { entityId: "mod" }))).toBe("a renommé le module Cardio → Cardiologie");
    expect(say(row("course", "UPDATE", { name: "HTA" }, { mergedInto: "ic", moved: { questions: 21 } }, { entityId: "hta" }))).toBe(
      "a fusionné le cours HTA dans Insuffisance cardiaque (21 questions déplacées)",
    );
    expect(say(row("approval_code_batch", "CREATE", null, { count: 200, facultyYearId: "fy3ora" }, { entityId: "Rentrée 2026" }))).toBe(
      "a généré 200 codes « Rentrée 2026 » (3A · Oran)",
    );
    expect(say(row("subscription", "UPDATE", { facultyYearId: "fy3alg" }, { transferredTo: { facultyYearId: "fy3ora", daysKept: 120 } }, { entityId: "s1" }))).toBe(
      "a transféré l'abonnement de Amine Benali : 3A · Alger → 3A · Oran (120 jours gardés)",
    );
    expect(say(row("payment_proof", "UPDATE", { status: "PENDING" }, { status: "APPROVED" }, { entityId: "p1" }))).toBe("a approuvé le reçu de Amine Benali (3A · Oran)");
    expect(say(row("user", "UPDATE", { role: "USER" }, { role: "SUB_ADMIN" }, { entityId: "u1" }))).toBe("a changé le rôle de Amine Benali : Étudiant → Sous-admin");
    expect(say(row("user", "DELETE", { email: "old@example.test" }, null, { entityId: "gone" }))).toBe("a supprimé le compte old@example.test");
    expect(say(row("something_new", "CREATE", null, null))).toBe("a créé something_new x");
  });

  it("free trial started by the student and ended by an admin", () => {
    const start = row(
      "subscription",
      "CREATE",
      null,
      { userId: "u1", facultyYearId: "fy3alg", source: "TRIAL", startsAt: "2026-12-15T13:05:00.000Z", expiresAt: "2026-12-18T13:05:00.000Z" },
      { entityId: "s1", actorId: "u1" },
    );
    // Algiers is UTC+1
    expect(say(start)).toBe("a commencé un essai gratuit de 3A · Alger (jusqu'au 18/12/2026 14:05)");
    const end = row(
      "subscription",
      "UPDATE",
      { startsAt: "2026-12-15T13:05:00.000Z", expiresAt: "2026-12-18T13:05:00.000Z" },
      { expiresAt: "2026-12-16T09:00:00.000Z", ended: true, reason: "Mauvaise année choisie", source: "TRIAL" },
      { entityId: "s1" },
    );
    expect(say(end)).toBe("a terminé l'essai gratuit 3A · Alger de Amine Benali « Mauvaise année choisie »");
    // A paid period ended keeps its old sentence
    expect(say(row("subscription", "UPDATE", null, { ended: true, reason: "Remboursé" }, { entityId: "s1" }))).toBe(
      "a terminé l'abonnement 3A · Alger de Amine Benali",
    );
  });
});

describe("refs and links", () => {
  it("collects the entity and the ids of before / after", () => {
    const refs = collectAuditRefs([
      row("question", "UPDATE", { courseId: "hta" }, { courseId: "ic" }, { entityId: "q1" }),
      row("subscription", "UPDATE", null, { transferredTo: { facultyYearId: "fy3ora" } }, { entityId: "s1" }),
    ]);
    expect([...refs.questions]).toEqual(["q1"]);
    expect([...refs.courses].sort()).toEqual(["hta", "ic"]);
    expect([...refs.facultyYears]).toEqual(["fy3ora"]);
    expect([...refs.subscriptions]).toEqual(["s1"]);
  });

  it("links only to what still exists, in its faculty", () => {
    const n = names();
    expect(auditEntityLink(row("question", "UPDATE", null, null, { entityId: "q1", facultyId: "ora" }), n)).toEqual({ href: "/admin/oran/questions/q1", label: "Ouvrir la question" });
    // No faculty on the row: found through the question's exam
    expect(auditEntityLink(row("question", "UPDATE", null, null, { entityId: "q1" }), n)?.href).toBe("/admin/oran/questions/q1");
    expect(auditEntityLink(row("exam", "DELETE", null, null, { entityId: "gone", facultyId: "ora" }), n)).toBeNull();
    expect(auditEntityLink(row("user", "UPDATE", null, null, { entityId: "u1" }), n)?.href).toBe("/admin/users/u1");
    expect(entityLogHref(["question", "question_report"], "q1")).toBe("/admin/audit?type=question%2Cquestion_report&q=q1");
  });
});

describe("URL state, cursor and days", () => {
  it("reads filters and drops unknown values", () => {
    const state = auditStateFromParams({ q: "#cmx1", faculty: "ora,none,bad id", action: "PUBLISH,NOPE", type: "question,nope", from: "2026-12-01", to: "2026-13-01" });
    expect(state.filters).toMatchObject({ entityId: "cmx1", facultyIds: ["ora"], noFaculty: true, actions: ["PUBLISH"], types: ["question"], from: "2026-12-01", to: null });
    expect(state.cursor).toBeNull();
  });

  it("round-trips the cursor and pages", () => {
    const cursor = formatCursor({ createdAt: "2026-12-08T10:00:00.000Z", id: "abc" });
    expect(parseCursor(cursor)).toEqual({ createdAt: new Date("2026-12-08T10:00:00.000Z"), id: "abc" });
    expect(parseCursor("nope")).toBeNull();
    const rows = [3, 2, 1].map((i) => ({ id: `r${i}`, createdAt: `2026-12-0${i}T00:00:00.000Z` }));
    expect(pageOf(rows, 2)).toEqual({ items: rows.slice(0, 2), nextCursor: formatCursor(rows[1]) });
    expect(pageOf(rows, 3).nextCursor).toBeNull();
  });

  it("groups by Algiers day and names the days", () => {
    const now = new Date("2026-12-08T10:00:00Z");
    // 23:30 UTC on the 7th is already the 8th in Algiers
    const groups = groupByDay([{ createdAt: "2026-12-07T23:30:00Z" }, { createdAt: "2026-12-07T22:30:00Z" }, { createdAt: "2026-12-01T09:00:00Z" }]);
    expect(groups.map((g) => [g.day, g.rows.length])).toEqual([
      ["2026-12-08", 1],
      ["2026-12-07", 1],
      ["2026-12-01", 1],
    ]);
    expect(dayLabel("2026-12-08", now)).toBe("Aujourd'hui");
    expect(dayLabel("2026-12-07", now)).toBe("Hier");
    expect(dayLabel("2026-12-01", now)).toBe("Mardi 1 décembre");
    expect(dayLabel("2025-12-01", now)).toBe("Lundi 1 décembre 2025");
  });
});

describe("diff", () => {
  it("keeps exactly the changed fields", () => {
    const rows = diffObjects({ name: "Cardio", sortOrder: 1, color: "red" }, { name: "Cardiologie", sortOrder: 1, emblemKey: "k" });
    expect(changedRows(rows).map((r) => [r.key, r.status])).toEqual([
      ["name", "changed"],
      ["color", "removed"],
      ["emblemKey", "added"],
    ]);
    expect(rows.find((r) => r.key === "sortOrder")?.status).toBe("same");
    // Key order and nested objects don't make a change
    expect(changedRows(diffObjects({ o: { a: 1, b: 2 } }, { o: { b: 2, a: 1 } }))).toEqual([]);
    expect(diffObjects(null, { a: 1 })[0].status).toBe("added");
    expect(diffObjects({ a: 1 }, null)[0].status).toBe("removed");
  });

  it("formats values in French", () => {
    const n = names();
    expect(formatAuditValue("courseId", "hta", n)).toBe("HTA");
    expect(formatAuditValue("courseId", "gone", n)).toBe("gone (supprimé)");
    expect(formatAuditValue("priceDzd", 4500, n)).toBe(formatPrice(4500));
    expect(formatAuditValue("isActive", false, n)).toBe("Non");
    expect(formatAuditValue("status", "PUBLISHED", n)).toBe("Publiée");
    expect(formatAuditValue("options", [{ label: "A", text: "Oui", isCorrect: true }, { label: "B", text: "Non", isCorrect: false }], n)).toBe("A ✓ Oui\nB · Non");
    expect(formatAuditValue("facultyIds", ["alg", "ora"], n)).toBe("Alger, Oran");
    expect(formatAuditValue("examYear", 2024, n)).toBe("2024");
    expect(formatAuditValue("length", "month", n)).toBe("1 mois");
  });

  it("diffs words and gives both texts back", () => {
    const before = "Le traitement de première intention est le furosémide par voie orale.";
    const after = "Le traitement de première intention est le furosémide par voie intraveineuse.";
    const parts = wordDiff(before, after);
    expect(parts.filter((p) => p.kind !== "same")).toEqual([
      { kind: "removed", text: "orale." },
      { kind: "added", text: "intraveineuse." },
    ]);
    expect(parts.filter((p) => p.kind !== "added").map((p) => p.text).join("")).toBe(before);
    expect(parts.filter((p) => p.kind !== "removed").map((p) => p.text).join("")).toBe(after);
    const middle = wordDiff("a b c d", "a x c d");
    expect(middle).toEqual([
      { kind: "same", text: "a " },
      { kind: "removed", text: "b" },
      { kind: "added", text: "x" },
      { kind: "same", text: " c d" },
    ]);
  });
});
