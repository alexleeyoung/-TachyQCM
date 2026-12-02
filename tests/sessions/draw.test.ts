import { describe, expect, it } from "vitest";

import { drawSessionQuestions, type DrawQuestion } from "@/lib/sessions/draw";

const q = (id: string, over: Partial<DrawQuestion> = {}): DrawQuestion => ({
  id,
  clinicalCaseId: null,
  examId: "e1",
  examYear: 2024,
  unitPosition: 1,
  casePosition: 0,
  ...over,
});

// Seeded generator so the random draws are repeatable
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

const QUESTIONS: DrawQuestion[] = [
  q("late", { examId: "e2", examYear: 2025, unitPosition: 1 }),
  q("a2", { unitPosition: 2 }),
  q("a1", { unitPosition: 1 }),
  // Clinical case at position 3, given out of order
  q("c2", { clinicalCaseId: "case", unitPosition: 3, casePosition: 2 }),
  q("c1", { clinicalCaseId: "case", unitPosition: 3, casePosition: 1 }),
  q("c3", { clinicalCaseId: "case", unitPosition: 3, casePosition: 3 }),
];

describe("drawSessionQuestions", () => {
  it("keeps every question in exam order by default", () => {
    expect(drawSessionQuestions(QUESTIONS, { limit: 99, shuffle: false })).toEqual(["a1", "a2", "c1", "c2", "c3", "late"]);
  });

  it("keeps clinical cases whole and in order when shuffling", () => {
    for (let seed = 1; seed < 20; seed++) {
      const ids = drawSessionQuestions(QUESTIONS, { limit: 99, shuffle: true, random: seeded(seed) });
      const start = ids.indexOf("c1");
      expect(ids.slice(start, start + 3)).toEqual(["c1", "c2", "c3"]);
      expect(ids).toHaveLength(6);
    }
  });

  it("never goes over the limit and never splits a case", () => {
    for (let seed = 1; seed < 20; seed++) {
      const ids = drawSessionQuestions(QUESTIONS, { limit: 4, shuffle: false, random: seeded(seed) });
      expect(ids.length).toBeLessThanOrEqual(4);
      const caseIds = ids.filter((id) => id.startsWith("c"));
      expect([0, 3]).toContain(caseIds.length);
    }
  });

  it("keeps the smallest case rather than nothing when every unit is too big", () => {
    const onlyCase = QUESTIONS.filter((x) => x.clinicalCaseId);
    expect(drawSessionQuestions(onlyCase, { limit: 1, shuffle: false })).toEqual(["c1", "c2", "c3"]);
  });
});
