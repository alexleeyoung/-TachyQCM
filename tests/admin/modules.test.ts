import { describe, expect, it } from "vitest";

import { cleanName, describeCounts, mergeStats, nameKey, parseCourseList } from "@/lib/admin/courses";
import { createCoursesSchema, mergeCoursesSchema, renameCourseSchema } from "@/lib/validations/admin/modules";

describe("nameKey", () => {
  it("ignores accents, case and extra spaces", () => {
    expect(nameKey("  Hypertension   Artérielle ")).toBe(nameKey("hypertension arterielle"));
    expect(nameKey("Pédiatrie")).not.toBe(nameKey("Pédiatrie II"));
  });
  it("cleanName collapses spaces", () => {
    expect(cleanName("  Asthme   de l'enfant ")).toBe("Asthme de l'enfant");
  });
});

describe("parseCourseList", () => {
  it("one course per line, empty lines skipped, bullets and numbering removed", () => {
    const { lines, toCreate } = parseCourseList("1. Insuffisance cardiaque\n\n- HTA\n• Valvulopathies\n12) Endocardite\r\nb) Péricardite", []);
    expect(toCreate).toEqual(["Insuffisance cardiaque", "HTA", "Valvulopathies", "Endocardite", "Péricardite"]);
    expect(lines.every((l) => l.status === "new")).toBe(true);
  });

  it("keeps numbers that are part of the name", () => {
    expect(parseCourseList("Diabète de type 2\n2019 réforme", []).toCreate).toEqual(["Diabète de type 2", "2019 réforme"]);
  });

  it("flags duplicates inside the list and names the module already has", () => {
    const { lines, toCreate } = parseCourseList("HTA\nAsthme\nhta\nBronchiolite\nasthme ", ["Bronchiolite"]);
    expect(lines.map((l) => l.status)).toEqual(["new", "new", "duplicate", "exists", "duplicate"]);
    expect(toCreate).toEqual(["HTA", "Asthme"]);
  });

  it("flags existing names accent- and case-insensitively", () => {
    expect(parseCourseList("pediatrie generale", ["Pédiatrie Générale"]).lines[0].status).toBe("exists");
  });

  it("flags names too short or too long", () => {
    const { lines, toCreate } = parseCourseList(`A\n${"x".repeat(121)}\nOK`, []);
    expect(lines.map((l) => l.status)).toEqual(["invalid", "invalid", "new"]);
    expect(toCreate).toEqual(["OK"]);
  });

  it("empty text gives nothing", () => {
    expect(parseCourseList(" \n\n  ", [])).toEqual({ lines: [], toCreate: [] });
  });
});

describe("mergeStats", () => {
  it("adds the counts and keeps the latest answer date", () => {
    const older = new Date("2026-10-01T10:00:00Z");
    const newer = new Date("2026-11-15T08:00:00Z");
    expect(mergeStats({ answeredCount: 12, correctCount: 7, lastAnsweredAt: newer }, { answeredCount: 5, correctCount: 5, lastAnsweredAt: older })).toEqual({
      answeredCount: 17,
      correctCount: 12,
      lastAnsweredAt: newer,
    });
    expect(mergeStats({ answeredCount: 1, correctCount: 0, lastAnsweredAt: older }, { answeredCount: 2, correctCount: 1, lastAnsweredAt: newer }).lastAnsweredAt).toBe(newer);
  });
});

describe("describeCounts", () => {
  it("joins non-zero counts with commas and « et »", () => {
    expect(describeCounts([[21, "question"], [4, "session"], [37, "statistique"]])).toBe("21 questions, 4 sessions et 37 statistiques");
    expect(describeCounts([[0, "question"], [1, "session"], [2, "cours", "cours"]])).toBe("1 session et 2 cours");
    expect(describeCounts([[1, "examen"]])).toBe("1 examen");
    expect(describeCounts([[0, "examen"]])).toBe("");
  });
});

describe("module and course schemas", () => {
  it("cleans names and rejects too short ones", () => {
    expect(renameCourseSchema.parse({ id: "c1", name: "  HTA   essentielle ", expectedName: "HTA" }).name).toBe("HTA essentielle");
    expect(renameCourseSchema.safeParse({ id: "c1", name: " a ", expectedName: "HTA" }).success).toBe(false);
  });

  it("limits a paste to 100 courses", () => {
    const names = Array.from({ length: 101 }, (_, i) => `Cours ${i}`);
    expect(createCoursesSchema.safeParse({ moduleId: "m1", names }).success).toBe(false);
    expect(createCoursesSchema.safeParse({ moduleId: "m1", names: names.slice(0, 100) }).success).toBe(true);
    expect(createCoursesSchema.safeParse({ moduleId: "m1", names: [] }).success).toBe(false);
  });

  it("refuses merging a course into itself", () => {
    expect(mergeCoursesSchema.safeParse({ sourceId: "c1", targetId: "c1" }).success).toBe(false);
    expect(mergeCoursesSchema.safeParse({ sourceId: "c1", targetId: "c2" }).success).toBe(true);
  });
});
