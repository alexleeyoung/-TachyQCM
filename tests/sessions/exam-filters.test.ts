import { describe, expect, it } from "vitest";

import {
  EMPTY_EXAM_FILTERS,
  buildSearchIndex,
  catalogIds,
  computeExamFacets,
  examRelaxSuggestions,
  examStateFromParams,
  examStateToSearch,
  groupYearsByDecade,
  highlightSegments,
  matchesExamFilters,
  normalizeSearch,
  searchMatcher,
  searchTerms,
  sortExams,
  toggleExamFilter,
  yearsSummary,
  type ExamFilters,
} from "@/lib/sessions/exam-filters";
import type { CatalogExam, ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

interface ExamInput {
  id: string;
  module?: string;
  kind?: SourceKind;
  year: number;
  period: ExamPeriod;
  questions?: number;
  cases?: number;
  qroc?: number;
  courses?: string[];
}

function exam(e: ExamInput): CatalogExam {
  return {
    id: e.id,
    moduleId: e.module ?? "pedia",
    kind: e.kind ?? "EXTERNAT",
    examYear: e.year,
    period: e.period,
    publishedAt: "2026-01-01T00:00:00.000Z",
    questionCount: e.questions ?? 20,
    typeCounts: { QCM: 10, QCS: 5, QROC: e.qroc ?? 0, CAS_CLINIQUE: e.cases ? 3 : 0 },
    caseCount: e.cases ?? 0,
    courseIds: e.courses ?? [],
  };
}

const MODULES = [
  { id: "pedia", name: "Pédiatrie", courses: [{ id: "bronch", name: "Bronchiolite" }, { id: "asthme", name: "Asthme" }] },
  { id: "cardio", name: "Cardiologie", courses: [{ id: "hta", name: "HTA" }] },
];

const CATALOG = [
  exam({ id: "a", year: 2024, period: "P2", courses: ["bronch"], cases: 1 }),
  exam({ id: "b", year: 2023, period: "P1", questions: 40, courses: ["asthme"] }),
  exam({ id: "c", year: 2023, period: "RATTRAPAGE", kind: "RESIDANAT", qroc: 2, courses: ["asthme"] }),
  exam({ id: "d", module: "cardio", year: 2022, period: "SYNTHESE", courses: ["hta"], cases: 2 }),
  exam({ id: "e", module: "cardio", year: 2024, period: "P1", qroc: 1, courses: ["hta"] }),
];

const filters = (f: Partial<ExamFilters>): ExamFilters => ({ ...EMPTY_EXAM_FILTERS, ...f });
const ids = (exams: CatalogExam[]) => exams.map((e) => e.id);
const index = buildSearchIndex(CATALOG, MODULES);
const search = (query: string) => ids(CATALOG.filter(searchMatcher(index, searchTerms(query)) ?? (() => true)));

describe("exam filters: search", () => {
  it("ignores accents and case", () => {
    expect(normalizeSearch("Synthèse PÉDIATRIE")).toBe("synthese pediatrie");
    expect(search("pediatrie")).toEqual(["a", "b", "c"]);
    expect(search("SYNTHÈSE")).toEqual(["d"]);
  });

  it("matches every word against module, kind, year, period and courses", () => {
    expect(search("externat 2023")).toEqual(["b"]);
    expect(search("bronchiolite")).toEqual(["a"]);
    expect(search("residanat")).toEqual(["c"]);
    expect(search("rattrapage")).toEqual(["c"]);
    expect(search("cardio p1")).toEqual(["e"]);
    expect(search("residanat 2022")).toEqual([]);
  });

  it("an empty query matches everything", () => {
    expect(searchMatcher(index, searchTerms("   "))).toBeUndefined();
    expect(search("")).toEqual(ids(CATALOG));
  });

  it("highlights matched words in the original text, accents kept", () => {
    expect(highlightSegments("Externat Oran", searchTerms("oran"))).toEqual([
      { text: "Externat ", match: false },
      { text: "Oran", match: true },
    ]);
    expect(highlightSegments("Hépatites", searchTerms("hepat"))).toEqual([
      { text: "Hépat", match: true },
      { text: "ites", match: false },
    ]);
    expect(highlightSegments("P2", [])).toEqual([{ text: "P2", match: false }]);
  });
});

describe("exam filters: matching", () => {
  it("nothing chosen = no restriction", () => {
    expect(CATALOG.every((e) => matchesExamFilters(e, EMPTY_EXAM_FILTERS))).toBe(true);
  });

  it("several values = OR, filters combine with AND", () => {
    const match = (f: Partial<ExamFilters>) => ids(CATALOG.filter((e) => matchesExamFilters(e, filters(f))));
    expect(match({ periods: ["P1", "P2"] })).toEqual(["a", "b", "e"]);
    expect(match({ periods: ["P1", "P2"], years: [2024] })).toEqual(["a", "e"]);
    expect(match({ periods: ["P1", "P2"], years: [2024], moduleIds: ["cardio"] })).toEqual(["e"]);
    expect(match({ sourceKinds: ["RESIDANAT"] })).toEqual(["c"]);
  });

  it("toggles a chip on and off", () => {
    const on = toggleExamFilter(EMPTY_EXAM_FILTERS, { key: "years", value: 2023 });
    expect(on.years).toEqual([2023]);
    expect(toggleExamFilter(on, { key: "years", value: 2023 }).years).toEqual([]);
  });
});

describe("exam filters: facets", () => {
  it("counts each chip under the other filters only", () => {
    const f = computeExamFacets(CATALOG, filters({ periods: ["P1"], years: [2024] }));
    expect(f.total).toBe(1); // e
    // Period chips ignore the period filter: exams of 2024 = a (P2), e (P1)
    expect(f.byPeriod.get("P1")).toBe(1);
    expect(f.byPeriod.get("P2")).toBe(1);
    // Year chips ignore the year filter: P1 exams = b (2023), e (2024)
    expect(f.byYear.get(2023)).toBe(1);
    expect(f.byYear.get(2024)).toBe(1);
    expect(f.byModule.get("cardio")).toBe(1);
    expect(f.byModule.get("pedia") ?? 0).toBe(0);
  });

  it("follows the search too", () => {
    const f = computeExamFacets(CATALOG, EMPTY_EXAM_FILTERS, searchMatcher(index, searchTerms("pediatrie externat")));
    expect(f.total).toBe(2);
    expect(f.bySource.get("EXTERNAT")).toBe(2);
    expect(f.bySource.get("RESIDANAT") ?? 0).toBe(0);
  });
});

describe("exam filters: sort", () => {
  it("newest first, then period order, then kind", () => {
    expect(ids(sortExams(CATALOG, "recent"))).toEqual(["e", "a", "b", "c", "d"]);
  });

  it("oldest first", () => {
    expect(ids(sortExams(CATALOG, "oldest"))).toEqual(["d", "b", "c", "e", "a"]);
  });

  it("by period (P1…P6, Rattrapage, Synthèse), newest first inside", () => {
    expect(ids(sortExams(CATALOG, "period"))).toEqual(["e", "b", "a", "c", "d"]);
  });

  it("most questions first", () => {
    expect(ids(sortExams(CATALOG, "questions"))[0]).toBe("b");
  });

  it("does not mutate the catalog", () => {
    const before = ids(CATALOG);
    sortExams(CATALOG, "oldest");
    expect(ids(CATALOG)).toEqual(before);
  });
});

describe("exam filters: empty-state fixes", () => {
  it("suggests removing one filter at a time, best first", () => {
    const f = filters({ periods: ["SYNTHESE"], years: [2024] });
    expect(CATALOG.filter((e) => matchesExamFilters(e, f))).toHaveLength(0);
    expect(examRelaxSuggestions(CATALOG, f)).toEqual([
      { key: "periods", label: "Retirer Période", count: 2 },
      { key: "years", label: "Retirer Année", count: 1 },
    ]);
  });

  it("skips fixes that still give nothing and keeps at most 3", () => {
    const f = filters({ periods: ["SYNTHESE"], years: [2024], sourceKinds: ["RESIDANAT"], moduleIds: ["cardio"] });
    expect(examRelaxSuggestions(CATALOG, f)).toEqual([]);
    const many = filters({ moduleIds: ["cardio"], periods: ["P2"], years: [2023], sourceKinds: ["RESIDANAT"] });
    expect(examRelaxSuggestions(CATALOG, many).length).toBeLessThanOrEqual(3);
  });

  it("can clear the search", () => {
    const matches = searchMatcher(index, searchTerms("pediatrie externat"));
    const s = examRelaxSuggestions(CATALOG, filters({ sourceKinds: ["RESIDANAT"] }), matches);
    expect(s.map((x) => x.key)).toEqual(["sourceKinds", "search"]);
    expect(s.find((x) => x.key === "search")?.count).toBe(1);
  });
});

describe("exam filters: URL", () => {
  const catalog = catalogIds(CATALOG);

  it("round-trips filters, sort, search and selection", () => {
    const state = {
      filters: filters({ moduleIds: ["cardio"], years: [2024, 2023], periods: ["P1" as const], sourceKinds: ["EXTERNAT" as const] }),
      sort: "period" as const,
      query: "oran 2023",
      examIds: ["e", "a"],
    };
    const search = examStateToSearch("3a", state);
    expect(search.startsWith("?year=3a")).toBe(true);
    const params = Object.fromEntries(new URLSearchParams(search));
    expect(examStateFromParams(params, catalog)).toEqual(state);
  });

  it("drops unknown or foreign values", () => {
    const s = examStateFromParams(
      { modules: "cardio,ghost", years: "2024,1999,abc", periods: "P2,P9", kind: "RESIDANAT,ORAN", content: "QROC", sort: "bad", exams: "a,zz,a" },
      catalog,
    );
    expect(s.filters).toEqual(filters({ moduleIds: ["cardio"], years: [2024], periods: ["P2"], sourceKinds: ["RESIDANAT"] }));
    expect(s.sort).toBe("recent");
    expect(s.examIds).toEqual(["a"]);
  });

  it("keeps at most the maximum number of exams", () => {
    const many = Array.from({ length: MAX_SESSION_EXAMS + 2 }, (_, i) => exam({ id: `x${i}`, year: 2020, period: "P1" }));
    const s = examStateFromParams({ exams: many.map((e) => e.id).join(",") }, catalogIds(many));
    expect(s.examIds).toHaveLength(MAX_SESSION_EXAMS);
  });

  it("reads the exam type from kind= and ignores the old src=", () => {
    expect(examStateFromParams({ kind: "EXTERNAT" }, catalog).filters.sourceKinds).toEqual(["EXTERNAT"]);
    expect(examStateFromParams({ src: "EXTERNAT" }, catalog).filters.sourceKinds).toEqual([]);
    const search = examStateToSearch("3a", { filters: filters({ sourceKinds: ["RESIDANAT"] }), sort: "recent", query: "", examIds: [] });
    expect(search).toBe("?year=3a&kind=RESIDANAT");
  });

  it("leaves defaults out of the URL", () => {
    expect(examStateToSearch("3a", { filters: EMPTY_EXAM_FILTERS, sort: "recent", query: "  ", examIds: [] })).toBe("?year=3a");
  });
});

describe("year picker", () => {
  it("groups years by decade, newest first, without duplicates", () => {
    expect(groupYearsByDecade([2009, 2024, 2019, 2020, 2024, 2011])).toEqual([
      { decade: 2020, label: "Années 2020", years: [2024, 2020] },
      { decade: 2010, label: "Années 2010", years: [2019, 2011] },
      { decade: 2000, label: "Années 2000", years: [2009] },
    ]);
    expect(groupYearsByDecade([])).toEqual([]);
  });

  it("summarizes the chosen years for the button", () => {
    expect(yearsSummary([])).toBe("Toutes les années");
    expect(yearsSummary([2019])).toBe("2019");
    expect(yearsSummary([2019, 2024])).toBe("2024, 2019");
    expect(yearsSummary([2012, 2019, 2024, 2003])).toBe("2024, 2019 +2");
  });
});
