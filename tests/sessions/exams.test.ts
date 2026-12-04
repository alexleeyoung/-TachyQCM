import { describe, expect, it } from "vitest";

import {
  PERIOD_ORDER,
  buildExamSessionName,
  comparePeriods,
  estimateExamMinutes,
  examLabel,
  periodLabel,
  type ExamPeriod,
  type NamingExam,
} from "@/lib/sessions/exams";
import { SESSION_NAME_MAX } from "@/lib/sessions/naming";
import { MAX_SESSION_EXAMS, createExamSessionSchema } from "@/lib/validations/session";

const exam = (over: Partial<NamingExam> = {}): NamingExam => ({
  moduleId: "cardio",
  moduleName: "Cardiologie",
  kind: "EXTERNAT",
  examYear: 2024,
  period: "P2",
  ...over,
});

describe("periods", () => {
  it("labels periods", () => {
    expect(periodLabel("P3")).toBe("P3");
    expect(periodLabel("RATTRAPAGE")).toBe("Rattrapage");
    expect(periodLabel("SYNTHESE")).toBe("Synthèse");
    expect(periodLabel("OTHER")).toBe("OTHER");
  });

  it("orders P1 … P6, then Rattrapage, then Synthèse", () => {
    const shuffled: ExamPeriod[] = ["SYNTHESE", "P2", "RATTRAPAGE", "P6", "P1"];
    expect([...shuffled].sort(comparePeriods)).toEqual(["P1", "P2", "P6", "RATTRAPAGE", "SYNTHESE"]);
    expect(PERIOD_ORDER).toHaveLength(8);
  });
});

describe("examLabel", () => {
  it("shows module, year, period and kind", () => {
    expect(examLabel(exam())).toBe("Cardiologie 2024 · P2 · Externat");
    expect(examLabel(exam({ period: "RATTRAPAGE" }))).toBe("Cardiologie 2024 · Rattrapage · Externat");
  });

  it("starts with the year without a module name", () => {
    expect(examLabel({ kind: "RESIDANAT", examYear: 2025, period: "SYNTHESE" })).toBe("2025 · Synthèse · Résidanat");
  });
});

describe("buildExamSessionName", () => {
  it("names one exam in full", () => {
    expect(buildExamSessionName([exam()])).toBe("Cardiologie · Externat 2024 P2");
  });

  it("names several exams of one module with their years", () => {
    expect(buildExamSessionName([exam({ examYear: 2024 }), exam({ examYear: 2022 }), exam({ examYear: 2023 })])).toBe(
      "Cardiologie · 3 examens (2022–2024)",
    );
    expect(buildExamSessionName([exam(), exam({ period: "P3" })])).toBe("Cardiologie · 2 examens (2024)");
  });

  it("names several modules in the chosen order", () => {
    const pneumo = { moduleId: "pneumo", moduleName: "Pneumologie" };
    const gastro = { moduleId: "gastro", moduleName: "Gastro-entérologie" };
    expect(buildExamSessionName([exam(pneumo), exam(), exam(pneumo), exam()])).toBe("Pneumologie + Cardiologie · 4 examens");
    expect(buildExamSessionName([exam(), exam(pneumo), exam(gastro)])).toBe("Cardiologie + 2 modules · 3 examens");
  });

  it("stays within the maximum length", () => {
    const long = exam({ moduleName: "M".repeat(90) });
    expect(buildExamSessionName([long]).length).toBeLessThanOrEqual(SESSION_NAME_MAX);
  });

  it("has a fallback for no exam", () => {
    expect(buildExamSessionName([])).toBe("Nouvelle session");
  });
});

describe("estimateExamMinutes", () => {
  const counts = (qcm: number, cas: number) => ({ questionCount: qcm + cas, typeCounts: { QCM: qcm, QCS: 0, QROC: 0, CAS_CLINIQUE: cas } });

  it("counts 1.5 min per question and 3 per clinical-case question", () => {
    expect(estimateExamMinutes([counts(40, 0)])).toBe(60);
    expect(estimateExamMinutes([counts(20, 0), counts(0, 10)])).toBe(60);
    expect(estimateExamMinutes([])).toBe(0);
  });
});

describe("createExamSessionSchema", () => {
  const base = { yearId: "year", examIds: ["a", "b"], name: "", timing: "PRACTICE", timeLimitMinutes: null };

  it("accepts a valid selection and keeps the order", () => {
    const parsed = createExamSessionSchema.safeParse({ ...base, examIds: ["b", "a"] });
    expect(parsed.success && parsed.data.examIds).toEqual(["b", "a"]);
  });

  it("refuses no exam, too many exams and duplicates", () => {
    expect(createExamSessionSchema.safeParse({ ...base, examIds: [] }).success).toBe(false);
    const tooMany = Array.from({ length: MAX_SESSION_EXAMS + 1 }, (_, i) => `e${i}`);
    expect(createExamSessionSchema.safeParse({ ...base, examIds: tooMany }).success).toBe(false);
    expect(createExamSessionSchema.safeParse({ ...base, examIds: ["a", "a"] }).success).toBe(false);
  });

  it("requires a time limit in exam mode", () => {
    expect(createExamSessionSchema.safeParse({ ...base, timing: "EXAM" }).success).toBe(false);
    expect(createExamSessionSchema.safeParse({ ...base, timing: "EXAM", timeLimitMinutes: 90 }).success).toBe(true);
  });
});
