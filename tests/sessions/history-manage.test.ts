import { describe, expect, it } from "vitest";

import {
  RESTART_LOCKED,
  RESTART_NOT_STARTED,
  attemptLabel,
  cardActions,
  deleteSummary,
  restartName,
  restartQuestionIds,
  restartSummary,
  restartVariantName,
  restartVariantSummary,
} from "@/lib/sessions/history";
import type { RestartRow } from "@/types/session-history";

const base = { answered: 3, questionsCount: 10, completedAt: null, locked: false };

describe("cardActions", () => {
  it("resumes a started session and allows a new attempt", () => {
    expect(cardActions(base)).toEqual({ resume: { kind: "resume", label: "Reprendre" }, restart: { enabled: true } });
  });

  it("starts a session with no answer, without a new attempt", () => {
    const actions = cardActions({ ...base, answered: 0 });
    expect(actions.resume.label).toBe("Commencer");
    expect(actions.restart).toEqual({ enabled: false, reason: RESTART_NOT_STARTED });
  });

  it("reviews a finished session", () => {
    expect(cardActions({ ...base, completedAt: "2026-12-01T00:00:00.000Z" }).resume).toEqual({ kind: "review", label: "Revoir" });
    expect(cardActions({ ...base, answered: 10 }).resume.kind).toBe("review");
  });

  it("renews a locked session and refuses a new attempt, whatever its answers", () => {
    const actions = cardActions({ ...base, locked: true });
    expect(actions.resume).toEqual({ kind: "renew", label: "Renouveler" });
    expect(actions.restart).toEqual({ enabled: false, reason: RESTART_LOCKED });
  });
});

describe("names and texts", () => {
  it("drops the dedupe suffix before deduping again", () => {
    expect(restartName("Cardio – révision")).toBe("Cardio – révision");
    expect(restartName("Cardio – révision (2)")).toBe("Cardio – révision");
    expect(restartName("Cardio (P2)")).toBe("Cardio (P2)");
    expect(restartName("(3)")).toBe("(3)");
  });

  it("labels attempts from the second one", () => {
    expect(attemptLabel(1)).toBeNull();
    expect(attemptLabel(2)).toBe("2ème tentative");
    expect(attemptLabel(5)).toBe("5ème tentative");
  });

  it("explains what a delete removes", () => {
    expect(deleteSummary(0)).toBe("Cette session n'a pas encore été commencée.");
    expect(deleteSummary(1)).toMatch(/^La réponse de cette session sera supprimée\. Elle ne comptera plus/);
    expect(deleteSummary(34)).toMatch(/^Les 34 réponses .* seront supprimées\. Elles ne compteront plus.*conservées/);
  });

  it("shows the current attempt in the restart text, score only when known", () => {
    expect(restartSummary({ questionsCount: 80, answered: 34, score: 62 })).toContain("mêmes 80 questions");
    expect(restartSummary({ questionsCount: 80, answered: 34, score: 62 })).toContain("(34/80 · 62 %)");
    expect(restartSummary({ questionsCount: 80, answered: 34, score: null })).toContain("(34/80)");
  });

  it("names the exams of an exam session in the restart text, in their order", () => {
    const one = restartSummary({ questionsCount: 1, answered: 0, score: null, mode: "exam", exams: [{ label: "Cardiologie 2024 · P2 · Externat" }] });
    expect(one).toContain("l'examen « Cardiologie 2024 · P2 · Externat », 1 question, dans le même ordre");
    const two = restartSummary({ questionsCount: 48, answered: 48, score: 75, mode: "exam", exams: [{ label: "B" }, { label: "A" }] });
    expect(two).toContain("les 2 mêmes examens (« B », « A »), 48 questions");
    expect(two).toContain("(48/48 · 75 %)");
    const five = restartSummary({ questionsCount: 90, answered: 0, score: null, mode: "exam", exams: ["A", "B", "C", "D", "E"].map((label) => ({ label })) });
    expect(five).toContain("les 5 mêmes examens (« A », « B », « C » +2)");
    // A QCM session (or an exam session without labels) keeps the QCM text
    expect(restartSummary({ questionsCount: 10, answered: 0, score: null, mode: "exam", exams: [] })).toContain("mêmes 10 questions");
  });

  it("adds the catalog progress line to the delete text of an answered exam session only", () => {
    expect(deleteSummary(3, "exam")).toMatch(/Cette action est définitive\. Ta progression sur ces examens dans le catalogue .* recalculée sans cette session\.$/);
    expect(deleteSummary(3)).not.toContain("catalogue");
    expect(deleteSummary(0, "exam")).toBe("Cette session n'a pas encore été commencée.");
  });
});

describe("restartQuestionIds", () => {
  const q = (id: string, clinicalCaseId: string | null = null, live = true): RestartRow => ({ questionId: id, clinicalCaseId, live });
  const rows = [q("a"), q("c1", "case"), q("c2", "case"), q("c3", "case"), q("b"), q("d", null, false), q("e")];

  it("keeps the old order and drops deleted questions", () => {
    expect(restartQuestionIds(rows, false)).toEqual(["a", "c1", "c2", "c3", "b", "e"]);
  });

  it("keeps a case together when one of its questions is gone", () => {
    expect(restartQuestionIds([q("a"), q("c1", "case"), q("c2", "case", false), q("c3", "case")], false)).toEqual(["a", "c1", "c3"]);
  });

  it("shuffles by units: cases whole and in order", () => {
    // random() = 0 always picks index 0: [a, case, b, e] → [case, b, e, a]
    const ids = restartQuestionIds(rows, true, () => 0);
    expect(ids).toEqual(["c1", "c2", "c3", "b", "e", "a"]);
    for (let seed = 1; seed < 20; seed++) {
      let x = seed;
      const random = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
      const shuffled = restartQuestionIds(rows, true, random);
      expect([...shuffled].sort()).toEqual(["a", "b", "c1", "c2", "c3", "e"]);
      const start = shuffled.indexOf("c1");
      expect(shuffled.slice(start, start + 3)).toEqual(["c1", "c2", "c3"]);
    }
  });

  it("gives nothing when every question was removed", () => {
    expect(restartQuestionIds([q("a", null, false), q("b", "case", false)], true)).toEqual([]);
  });

  it("keeps only the picked questions, a picked case question bringing its whole case (part 3)", () => {
    const pick = (row: RestartRow, picked: boolean): RestartRow => ({ ...row, picked });
    const subset = [pick(q("a"), false), pick(q("c1", "case"), false), pick(q("c2", "case"), true), pick(q("c3", "case"), false), pick(q("b"), true)];
    expect(restartQuestionIds(subset, false)).toEqual(["c1", "c2", "c3", "b"]);
    expect(restartQuestionIds(subset.map((r) => ({ ...r, picked: false })), false)).toEqual([]);
  });
});

describe("restart variants (part 3)", () => {
  it("names a subset attempt after its variant, once", () => {
    expect(restartVariantName("Cardio (2)", "all")).toBe("Cardio");
    expect(restartVariantName("Cardio (2)", "wrong")).toBe("Cardio · erreurs");
    expect(restartVariantName("Cardio · erreurs (3)", "wrong")).toBe("Cardio · erreurs");
    expect(restartVariantName("Cardio", "flagged")).toBe("Cardio · marquées");
    expect(restartVariantName("x".repeat(80), "wrong").length).toBeLessThanOrEqual(80);
  });

  it("explains a subset restart", () => {
    expect(restartVariantSummary("wrong", 4)).toContain("tes 4 questions fausses");
    expect(restartVariantSummary("flagged", 1)).toContain("ta question marquée");
  });
});
