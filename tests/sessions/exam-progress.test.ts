import { describe, expect, it } from "vitest";

import {
  EMPTY_EXAM_FILTERS,
  computeExamFacets,
  examStateFromParams,
  examStateToSearch,
  matchesExamFilters,
  sortExams,
  type ExamFilters,
  type FilterExam,
} from "@/lib/sessions/exam-filters";
import {
  buildMistakesSessionName,
  examMine,
  examScore,
  examStatus,
  isNewExam,
  pickLatestYear,
  pickNeverDone,
  pickSamePeriod,
  type CatalogExam,
  type ExamPeriod,
  type ExamProgress,
  type ExamStatus,
} from "@/lib/sessions/exams";

function exam(id: string, year: number, period: ExamPeriod, extra: Partial<CatalogExam> = {}): CatalogExam {
  return {
    id,
    moduleId: "pedia",
    kind: "EXTERNAT",
    examYear: year,
    period,
    publishedAt: "2026-01-01T00:00:00.000Z",
    questionCount: 20,
    typeCounts: { QCM: 20, QCS: 0, QROC: 0, CAS_CLINIQUE: 0 },
    caseCount: 0,
    courseIds: [],
    ...extra,
  };
}

function progress(examId: string, answered: number, correct: number, extra: Partial<ExamProgress> = {}): ExamProgress {
  return {
    examId,
    answered,
    correct,
    wrong: answered - correct,
    lastAnsweredAt: null,
    openSessionId: null,
    lastCompletedSessionId: null,
    ...extra,
  };
}

describe("examStatus and examScore", () => {
  it("todo with no answer, started in between, done when every question is answered", () => {
    expect(examStatus(undefined, 20)).toBe("todo");
    expect(examStatus(progress("a", 0, 0), 20)).toBe("todo");
    expect(examStatus(progress("a", 7, 3), 20)).toBe("started");
    expect(examStatus(progress("a", 20, 15), 20)).toBe("done");
  });

  it("scores against the exam's question count, rounded and capped", () => {
    expect(examScore(progress("a", 20, 15), 20)).toBe(75);
    expect(examScore(progress("a", 45, 32), 45)).toBe(71);
    expect(examScore(progress("a", 30, 30), 20)).toBe(100);
    expect(examScore(undefined, 20)).toBe(0);
  });

  it("examMine gives a score only to done exams and keeps the session ids", () => {
    const started = examMine(progress("a", 5, 4, { openSessionId: "s1" }), 20);
    expect(started).toMatchObject({ status: "started", answered: 5, score: null, wrong: 1, openSessionId: "s1" });
    const done = examMine(progress("a", 20, 10, { lastCompletedSessionId: "s2" }), 20);
    expect(done).toMatchObject({ status: "done", score: 50, lastCompletedSessionId: "s2" });
    expect(examMine(undefined, 20)).toMatchObject({ status: "todo", answered: 0, score: null, openSessionId: null });
  });
});

describe("isNewExam", () => {
  const now = new Date("2026-12-03T12:00:00.000Z");
  it("is new for 30 days after creation", () => {
    expect(isNewExam({ publishedAt: "2026-11-20T00:00:00.000Z" }, now)).toBe(true);
    expect(isNewExam({ publishedAt: "2026-11-04T13:00:00.000Z" }, now)).toBe(true);
    expect(isNewExam({ publishedAt: "2026-11-03T11:00:00.000Z" }, now)).toBe(false);
    expect(isNewExam({ publishedAt: "not a date" }, now)).toBe(false);
    expect(isNewExam({ publishedAt: null }, now)).toBe(false);
  });
});

describe("quick picks", () => {
  const catalog = [
    exam("a", 2024, "P2"),
    exam("b", 2024, "P1", { moduleId: "cardio" }),
    exam("c", 2023, "P2"),
    exam("d", 2022, "P2", { moduleId: "cardio" }),
    exam("e", 2023, "P1"),
  ];

  it("latest year: every exam of the newest year of the chosen modules", () => {
    expect(pickLatestYear(catalog, [], 10)).toEqual(["b", "a"]);
    expect(pickLatestYear(catalog, ["cardio"], 10)).toEqual(["b"]);
    expect(pickLatestYear(catalog, ["pedia"], 1)).toEqual(["a"]);
    expect(pickLatestYear(catalog, ["none"], 10)).toEqual([]);
  });

  it("never done: up to 3, newest first", () => {
    const status: Record<string, ExamStatus> = { a: "done", b: "todo", c: "todo", d: "todo", e: "started" };
    expect(pickNeverDone(catalog, (id) => status[id], [])).toEqual(["b", "c", "d"]);
    expect(pickNeverDone(catalog, (id) => status[id], ["pedia"])).toEqual(["c"]);
    expect(pickNeverDone(catalog, () => undefined, [])).toEqual([]);
  });

  it("same period: every year of one period, newest first", () => {
    expect(pickSamePeriod(catalog, "P2", [], 10)).toEqual(["a", "c", "d"]);
    expect(pickSamePeriod(catalog, "P2", ["cardio"], 10)).toEqual(["d"]);
    expect(pickSamePeriod(catalog, "P2", [], 2)).toEqual(["a", "c"]);
  });
});

describe("status and 'nouveau' filters, score sorts", () => {
  const view = (e: CatalogExam, mine: ExamProgress | undefined | null, isNew = false): FilterExam => ({
    ...e,
    isNew,
    mine: mine === null ? null : examMine(mine, e.questionCount),
  });
  const views = [
    view(exam("todo", 2024, "P1"), undefined, true),
    view(exam("started", 2023, "P1"), progress("started", 5, 5)),
    view(exam("low", 2022, "P1"), progress("low", 20, 6)),
    view(exam("high", 2021, "P1"), progress("high", 20, 18)),
  ];
  const f = (x: Partial<ExamFilters>): ExamFilters => ({ ...EMPTY_EXAM_FILTERS, ...x });
  const match = (x: Partial<ExamFilters>) => views.filter((e) => matchesExamFilters(e, f(x))).map((e) => e.id);

  it("filters by status (OR inside) and by 'nouveau'", () => {
    expect(match({ status: ["todo"] })).toEqual(["todo"]);
    expect(match({ status: ["started", "done"] })).toEqual(["started", "low", "high"]);
    expect(match({ fresh: ["NEW"] })).toEqual(["todo"]);
    expect(match({ fresh: ["NEW"], status: ["done"] })).toEqual([]);
  });

  it("an active status filter matches nothing while the progress loads", () => {
    const loading = view(exam("x", 2024, "P1"), null);
    expect(matchesExamFilters(loading, f({ status: ["todo"] }))).toBe(false);
    expect(matchesExamFilters(loading, f({}))).toBe(true);
  });

  it("counts status and 'nouveau' facets", () => {
    const facets = computeExamFacets(views, f({ status: ["done"] }));
    expect(facets.byStatus.get("todo")).toBe(1);
    expect(facets.byStatus.get("done")).toBe(2);
    expect(facets.byFresh.get("NEW")).toBeUndefined();
    expect(computeExamFacets(views, f({})).byFresh.get("NEW")).toBe(1);
  });

  it("sorts never done first, and lowest score first", () => {
    const shuffled = [views[3], views[1], views[0], views[2]];
    expect(sortExams(shuffled, "todo").map((e) => e.id)).toEqual(["todo", "started", "low", "high"]);
    expect(sortExams(shuffled, "score").map((e) => e.id)).toEqual(["low", "high", "started", "todo"]);
  });

  it("keeps status and 'nouveau' in the URL", () => {
    const catalog = { moduleIds: new Set<string>(), examIds: new Set<string>(), years: new Set<number>() };
    const state = examStateFromParams({ status: "done,bogus,todo", new: "1", sort: "score" }, catalog);
    expect(state.filters.status).toEqual(["done", "todo"]);
    expect(state.filters.fresh).toEqual(["NEW"]);
    expect(state.sort).toBe("score");
    expect(examStateToSearch("3a", state)).toBe("?year=3a&status=done%2Ctodo&new=1&sort=score");
  });
});

describe("buildMistakesSessionName", () => {
  it("prefixes the exam's session name", () => {
    expect(
      buildMistakesSessionName({ moduleId: "c", moduleName: "Cardiologie", kind: "EXTERNAT", examYear: 2024, period: "P2" }),
    ).toBe("Erreurs · Cardiologie · Externat 2024 P2");
  });
});
