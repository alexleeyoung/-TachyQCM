import { describe, expect, it } from "vitest";

import {
  EMPTY_HISTORY_STATE,
  comboKey,
  comboLabel,
  computeHistoryFacets,
  filterHistory,
  filterSummary,
  historyPage,
  historyRelaxSuggestions,
  historyStateFromParams,
  historyStateToSearch,
  moduleSummary,
  pageNumbers,
  sessionScore,
  sessionStatus,
  sortHistory,
} from "@/lib/sessions/history";
import type { HistoryRow, HistoryState } from "@/types/session-history";

const CARDIO = { id: "cardio", name: "Cardiologie", sort: 1 };
const PNEUMO = { id: "pneumo", name: "Pneumologie", sort: 2 };
const NEPHRO = { id: "nephro", name: "Néphrologie", sort: 3 };

function row(over: Partial<HistoryRow> = {}): HistoryRow {
  return {
    id: "s1",
    name: "Session",
    timing: "PRACTICE",
    timeLimitMinutes: null,
    shuffle: false,
    examYearFrom: null,
    examYearTo: null,
    typeFilters: [],
    kindFilters: [],
    modules: [CARDIO],
    questionsCount: 10,
    answered: 0,
    correct: 0,
    completedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    locked: false,
    attempt: 1,
    matches: true,
    ...over,
  };
}

const state = (over: Partial<HistoryState> = {}): HistoryState => ({ ...EMPTY_HISTORY_STATE, ...over });

describe("session status and score", () => {
  it("locked wins, then finished, started, not started", () => {
    expect(sessionStatus(row({ locked: true, completedAt: "2026-12-02T00:00:00.000Z" }))).toBe("locked");
    expect(sessionStatus(row({ completedAt: "2026-12-02T00:00:00.000Z" }))).toBe("done");
    expect(sessionStatus(row({ answered: 10 }))).toBe("done");
    expect(sessionStatus(row({ answered: 3 }))).toBe("started");
    expect(sessionStatus(row())).toBe("todo");
  });

  it("hides the score before any answer and during an unfinished exam", () => {
    expect(sessionScore(row())).toBeNull();
    expect(sessionScore(row({ timing: "EXAM", answered: 5, correct: 4 }))).toBeNull();
    expect(sessionScore(row({ timing: "EXAM", answered: 5, correct: 4, completedAt: "2026-12-02T00:00:00.000Z" }))).toBe(80);
    expect(sessionScore(row({ answered: 3, correct: 2 }))).toBe(67);
  });
});

describe("labels", () => {
  it("summarises the modules", () => {
    expect(moduleSummary(["Cardiologie"])).toBe("Cardiologie");
    expect(moduleSummary(["Cardiologie", "Pneumologie"])).toBe("Cardiologie, Pneumologie");
    expect(moduleSummary(["A", "B", "C", "D"])).toBe("A, B +2");
  });

  it("gives a combination the same key whatever the order, labelled in program order", () => {
    expect(comboKey(["pneumo", "cardio"])).toBe(comboKey(["cardio", "pneumo", "cardio"]));
    expect(comboLabel([PNEUMO, CARDIO])).toBe("Cardiologie + Pneumologie");
  });

  it("summarises the session's filters", () => {
    expect(filterSummary(row())).toBeNull();
    expect(filterSummary(row({ examYearFrom: 2019, examYearTo: 2024, typeFilters: ["QCM", "CAS_CLINIQUE"], kindFilters: ["EXTERNAT"] }))).toBe(
      "2019 → 2024 · QCM, Cas clinique · Externat",
    );
    expect(filterSummary(row({ examYearFrom: 2023, examYearTo: 2023 }))).toBe("2023");
    expect(filterSummary(row({ examYearTo: 2020 }))).toBe("Jusqu'à 2020");
  });
});

describe("URL state", () => {
  const known = { moduleIds: new Set(["cardio", "pneumo"]), combos: new Set([comboKey(["cardio", "pneumo"])]) };

  it("round-trips and drops unknown values", () => {
    const s = state({
      query: "hépat",
      moduleIds: ["cardio", "pneumo"],
      matchAll: true,
      mix: "mixed",
      combos: [comboKey(["cardio", "pneumo"])],
      statuses: ["started"],
      sort: "score",
      page: 3,
    });
    const search = historyStateToSearch("3a", s);
    const params = Object.fromEntries(new URLSearchParams(search));
    expect(params.year).toBe("3a");
    expect(historyStateFromParams(params, known)).toEqual(s);

    const bad = historyStateFromParams({ modules: "cardio,ghost", combo: "x+y", status: "nope,done", sort: "weird", page: "-4", mix: "both" }, known);
    expect(bad).toMatchObject({ moduleIds: ["cardio"], combos: [], statuses: ["done"], sort: "recent", page: 1, mix: null });
  });

  it("leaves the defaults out", () => {
    expect(historyStateToSearch(null, EMPTY_HISTORY_STATE)).toBe("");
    expect(historyStateToSearch("3a", state({ moduleIds: ["cardio"], matchAll: true }))).toBe("?year=3a&modules=cardio");
  });
});

describe("filters and facets", () => {
  const rows = [
    row({ id: "a", modules: [CARDIO] }),
    row({ id: "b", modules: [CARDIO, PNEUMO], answered: 3 }),
    row({ id: "c", modules: [PNEUMO, CARDIO], timing: "EXAM" }),
    row({ id: "d", modules: [CARDIO, PNEUMO, NEPHRO], locked: true }),
    row({ id: "e", modules: [NEPHRO], matches: false }),
  ];
  const ids = (s: HistoryState) => filterHistory(rows, s).map((r) => r.id);

  it("matches at least one module, or all of them", () => {
    expect(ids(state({ moduleIds: ["pneumo", "nephro"] }))).toEqual(["b", "c", "d", "e"]);
    expect(ids(state({ moduleIds: ["pneumo", "nephro"], matchAll: true }))).toEqual(["d"]);
  });

  it("filters mixed sessions and exact combinations", () => {
    expect(ids(state({ mix: "single" }))).toEqual(["a", "e"]);
    expect(ids(state({ mix: "mixed" }))).toEqual(["b", "c", "d"]);
    expect(ids(state({ combos: [comboKey(["cardio", "pneumo"])] }))).toEqual(["b", "c"]);
  });

  it("applies the search only when there is one", () => {
    expect(ids(state())).toContain("e");
    expect(ids(state({ query: "x" }))).not.toContain("e");
  });

  it("counts each chip under the other filters", () => {
    const facets = computeHistoryFacets(rows, state({ mix: "mixed", statuses: ["started"] }));
    expect(facets.byMix).toEqual({ single: 0, mixed: 1 });
    expect(facets.byStatus).toEqual({ todo: 1, started: 1, done: 0, locked: 1 });
    expect(facets.byModule).toEqual({ cardio: 1, pneumo: 1 });
    expect(facets.combos).toEqual([
      { key: comboKey(["cardio", "pneumo"]), label: "Cardiologie + Pneumologie", count: 1 },
      { key: comboKey(["cardio", "pneumo", "nephro"]), label: "Cardiologie + Pneumologie + Néphrologie", count: 0 },
    ]);
  });

  it("suggests removing the filter that brings sessions back", () => {
    const relax = historyRelaxSuggestions(rows, state({ mix: "single", statuses: ["started"] }));
    // Removing the status gives back 2 sessions (a, e), removing "Un seul module" only 1 (b)
    expect(relax.map((r) => r.label)).toEqual(["Retirer le statut", "Retirer « Un seul module »"]);
    expect(filterHistory(rows, relax[0].state).length).toBeGreaterThan(0);
  });
});

describe("sort and pages", () => {
  it("sorts by lowest score with unscored sessions last", () => {
    const rows = [
      row({ id: "none" }),
      row({ id: "high", answered: 4, correct: 4 }),
      row({ id: "low", answered: 4, correct: 1 }),
    ];
    expect(sortHistory(rows, "score").map((r) => r.id)).toEqual(["low", "high", "none"]);
  });

  it("sorts by progress and by name", () => {
    const rows = [row({ id: "half", name: "b", answered: 5 }), row({ id: "zero", name: "A" })];
    expect(sortHistory(rows, "progress").map((r) => r.id)).toEqual(["zero", "half"]);
    expect(sortHistory(rows, "name").map((r) => r.id)).toEqual(["zero", "half"]);
  });

  it("clamps a page past the end to the last page", () => {
    const items = Array.from({ length: 45 }, (_, i) => i);
    expect(historyPage(items, 9)).toMatchObject({ page: 3, pageCount: 3, items: [40, 41, 42, 43, 44] });
    expect(historyPage([], 2)).toMatchObject({ page: 1, pageCount: 1, items: [] });
  });

  it("numbers the pages with gaps", () => {
    expect(pageNumbers(1, 1)).toEqual([1]);
    expect(pageNumbers(5, 9)).toEqual([1, "gap", 4, 5, 6, "gap", 9]);
    expect(pageNumbers(1, 9)).toEqual([1, 2, "gap", 9]);
    expect(pageNumbers(3, 9)).toEqual([1, 2, 3, 4, "gap", 9]);
  });
});
