import { describe, expect, it } from "vitest";

import {
  buildCoverage,
  EXAM_TABLE,
  examAdminLabel,
  examContent,
  examsViewFromParams,
  excerpt,
  orderExamContent,
  pickCoverageSource,
  queryExams,
  studentCatalogHref,
} from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { examFieldsSchema } from "@/lib/validations/admin/exams";
import type { AdminExamRow } from "@/types/admin-exams";

function row(over: Partial<AdminExamRow>): AdminExamRow {
  return {
    id: "e",
    moduleId: "cardio",
    moduleName: "Cardiologie",
    studyYearId: "y3",
    studyYearName: "3ème année",
    studyYearSlug: "3a",
    studyYearOrder: 3,
    sourceId: "alger",
    sourceName: "Externat Alger",
    sourceKind: "EXTERNAT",
    examYear: 2024,
    period: "P1",
    isFreeSample: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    published: 10,
    drafts: 0,
    deleted: 0,
    cases: 0,
    ...over,
  };
}

const rows = [
  row({ id: "a", examYear: 2024, period: "P2", published: 18, drafts: 2, createdAt: "2026-03-01T00:00:00.000Z" }),
  row({ id: "b", examYear: 2023, period: "P1", published: 20, createdAt: "2026-02-01T00:00:00.000Z" }),
  row({ id: "c", moduleId: "pedia", moduleName: "Pédiatrie", examYear: 2024, period: "RATTRAPAGE", published: 0, sourceId: "oran", sourceName: "Externat Oran" }),
  row({ id: "d", moduleId: "anat", moduleName: "Anatomie", studyYearId: "y1", studyYearName: "1ère année", studyYearSlug: "1a", studyYearOrder: 1, published: 5 }),
];

const state = (params: Record<string, string>) => tableStateFromParams(params, EXAM_TABLE);

describe("labels", () => {
  it("formats the admin label", () => {
    expect(examAdminLabel({ moduleName: "Cardiologie", examYear: 2024, period: "P2" })).toBe("Cardiologie 2024 · P2");
    expect(examAdminLabel({ moduleName: "Cardiologie", examYear: 2023, period: "RATTRAPAGE" })).toBe("Cardiologie 2023 · Rattrapage");
  });

  it("gives the content state", () => {
    expect(examContent({ published: 0, drafts: 0 })).toBe("empty");
    expect(examContent({ published: 3, drafts: 1 })).toBe("drafts");
    expect(examContent({ published: 3, drafts: 0 })).toBe("complete");
  });

  it("shortens statements on one line", () => {
    expect(excerpt("a\n  b")).toBe("a b");
    expect(excerpt("x".repeat(200), 10)).toBe(`${"x".repeat(9)}…`);
  });

  it("links to the student catalog with the exam in the tray", () => {
    expect(studentCatalogHref({ id: "e1", studyYearSlug: "3a" })).toBe("/sessions/new/exam?year=3a&exams=e1");
  });
});

describe("queryExams", () => {
  it("sorts newest first by default and counts totals", () => {
    const page = queryExams(rows, state({}));
    expect(page.rows[0].id).toBe("a");
    expect(page.totalAll).toBe(4);
    expect(page.publishedAll).toBe(43);
  });

  it("searches accent-insensitively on every word", () => {
    expect(queryExams(rows, state({ q: "pediatrie oran" })).rows.map((r) => r.id)).toEqual(["c"]);
    expect(queryExams(rows, state({ q: "cardio 2023" })).rows.map((r) => r.id)).toEqual(["b"]);
    expect(queryExams(rows, state({ q: "ratt" })).rows.map((r) => r.id)).toEqual(["c"]);
  });

  it("filters (OR inside, AND between) and counts each option under the other filters", () => {
    const page = queryExams(rows, state({ examYear: "2024", content: "drafts,empty" }));
    expect(page.rows.map((r) => r.id).sort()).toEqual(["a", "c"]);
    const year2023 = page.options.examYear.find((o) => o.value === "2023");
    expect(year2023?.count).toBe(0); // b is complete
    const complete = page.options.content.find((o) => o.value === "complete");
    expect(complete?.count).toBe(1); // d (2024, complete)
  });

  it("limits module options to the chosen study years", () => {
    const page = queryExams(rows, state({ studyYear: "y1" }));
    expect(page.options.module.map((o) => o.value)).toEqual(["anat"]);
    expect(page.options.module[0].label).toBe("Anatomie · 1ère année");
  });

  it("sorts by fewest questions and by exam year", () => {
    expect(queryExams(rows, state({ sort: "fewest" })).rows[0].id).toBe("c");
    expect(queryExams(rows, state({ sort: "year" })).rows.map((r) => r.examYear)).toEqual([2024, 2024, 2024, 2023]);
  });

  it("paginates", () => {
    const page = queryExams(Array.from({ length: 30 }, (_, i) => row({ id: `r${i}` })), state({ page: "2" }));
    expect(page.rows).toHaveLength(5);
    expect(page.window.from).toBe(26);
  });

  it("reads the view from the URL", () => {
    expect(examsViewFromParams({ view: "coverage" })).toBe("coverage");
    expect(examsViewFromParams({ view: "nope" })).toBe("table");
  });
});

describe("coverage", () => {
  const now = new Date("2026-12-03T00:00:00Z");
  const exams = [
    { id: "x", sourceId: "alger", examYear: 2024, period: "P2" as const, published: 18, drafts: 0 },
    { id: "y", sourceId: "alger", examYear: 2018, period: "P1" as const, published: 5, drafts: 2 },
    { id: "z", sourceId: "oran", examYear: 2025, period: "P5" as const, published: 3, drafts: 0 },
  ];

  it("shows the years from this year down to the oldest exam, base periods plus the ones used", () => {
    const grid = buildCoverage(exams, "alger", now);
    expect(grid.rows[0].year).toBe(2026);
    expect(grid.rows.at(-1)?.year).toBe(2018);
    expect(grid.periods).toEqual(["P1", "P2", "P3", "P5", "RATTRAPAGE", "SYNTHESE"]);
    const y2024 = grid.rows.find((r) => r.year === 2024)!;
    expect(y2024.cells.find((c) => c.period === "P2")?.exam?.id).toBe("x");
    expect(y2024.cells.find((c) => c.period === "P1")?.exam).toBeNull();
  });

  it("shows at least 5 years", () => {
    expect(buildCoverage([], "alger", now).rows.map((r) => r.year)).toEqual([2026, 2025, 2024, 2023, 2022]);
  });

  it("picks the source with the most exams", () => {
    expect(pickCoverageSource(exams, ["oran", "alger"])).toBe("alger");
    expect(pickCoverageSource([], ["oran", "alger"])).toBe("oran");
    expect(pickCoverageSource([], [])).toBeNull();
  });
});

describe("orderExamContent", () => {
  it("places cases among standalone questions, standalone first on a tie, case questions in order", () => {
    const questions = [
      { id: "q1", position: 1, caseId: null },
      { id: "q3", position: 3, caseId: null },
      { id: "c1b", position: 2, caseId: "c1" },
      { id: "c1a", position: 1, caseId: "c1" },
    ];
    const cases = [
      { id: "c1", position: 2 },
      { id: "c2", position: 3 },
    ];
    const slots = orderExamContent(questions, cases);
    expect(slots.map((s) => (s.kind === "question" ? s.question.id : `${s.case.id}#${s.number}`))).toEqual(["q1", "c1#1", "q3", "c2#2"]);
    const first = slots[1];
    expect(first.kind === "case" && first.questions.map((q) => q.id)).toEqual(["c1a", "c1b"]);
  });
});

describe("examFieldsSchema", () => {
  const valid = { moduleId: "m", sourceId: "s", examYear: "2024", period: "P2", isFreeSample: false };

  it("accepts a valid exam and coerces the year", () => {
    expect(examFieldsSchema.parse(valid).examYear).toBe(2024);
  });

  it("refuses years out of 1990 … next year, unknown periods and missing module", () => {
    expect(examFieldsSchema.safeParse({ ...valid, examYear: "1989" }).success).toBe(false);
    expect(examFieldsSchema.safeParse({ ...valid, examYear: String(new Date().getFullYear() + 2) }).success).toBe(false);
    expect(examFieldsSchema.safeParse({ ...valid, period: "P9" }).success).toBe(false);
    expect(examFieldsSchema.safeParse({ ...valid, moduleId: "" }).success).toBe(false);
  });
});
