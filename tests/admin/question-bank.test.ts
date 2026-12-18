import { describe, expect, it } from "vitest";

import {
  activeSavedView,
  algiersDayEnd,
  algiersDayStart,
  bankStateFromParams,
  bankStateToSearch,
  bankTabFromParams,
  EDITOR_VIEW_KEYS,
  idQuery,
  likeContains,
  nextAfterRemoval,
  savedViews,
  sharedModule,
  stepIn,
  validDay,
} from "@/lib/admin/question-bank";
import { bulkChangeCourseSchema, bulkIdsSchema } from "@/lib/validations/admin/question-bank";

describe("bank tabs", () => {
  it("reads the tab, all by default", () => {
    expect(bankTabFromParams({})).toBe("all");
    // Old links of the review queue and the sent-back list open the whole bank
    expect(bankTabFromParams({ tab: "review" })).toBe("all");
    expect(bankTabFromParams({ tab: "sentBack" })).toBe("all");
    expect(bankTabFromParams({ tab: "trash" })).toBe("trash");
    expect(bankTabFromParams({ tab: "bogus" })).toBe("all");
  });
});

describe("bank URL state", () => {
  it("keeps known values, drops unknown ones (an old status filter included) and bad dates", () => {
    const state = bankStateFromParams({
      q: "  insuffisance  ",
      type: "QCM,CASE,XYZ",
      status: "draft",
      flag: "noExplanation,reported",
      kind: "RESIDANAT,INTERNAT",
      module: "m1,m1,m2",
      createdFrom: "2026-02-30",
      createdTo: "2026-11-30",
      sort: "nope",
      page: "3",
      size: "50",
    });
    expect(state.q).toBe("insuffisance");
    expect(state.filters.type).toEqual(["QCM", "CASE"]);
    expect(state.filters).not.toHaveProperty("status");
    expect(state.filters.flag).toEqual(["noExplanation", "reported"]);
    expect(state.filters.kind).toEqual(["RESIDANAT"]);
    expect(state.filters.module).toEqual(["m1", "m2"]);
    expect(state.dates).toEqual({ createdFrom: null, createdTo: "2026-11-30", updatedFrom: null, updatedTo: null });
    expect(state.sort).toBe("updated");
    expect(state.page).toBe(3);
    expect(state.size).toBe(50);
  });

  it("writes the state back, defaults left out", () => {
    const state = bankStateFromParams({ type: "CASE", updatedTo: "2026-12-01", sort: "oldest" });
    expect(bankStateToSearch(state, { tab: "all" })).toBe("?tab=all&updatedTo=2026-12-01&type=CASE&sort=oldest");
    expect(bankStateToSearch(bankStateFromParams({}))).toBe("");
  });

  it("checks real calendar days", () => {
    expect(validDay("2026-12-08")).toBe("2026-12-08");
    expect(validDay("2026-13-01")).toBeNull();
    expect(validDay("2026-2-1")).toBeNull();
    expect(validDay(undefined)).toBeNull();
  });
});

describe("search", () => {
  it("#id jumps to a question (6 characters at least)", () => {
    expect(idQuery("#CMX1ABC9")).toBe("cmx1abc9");
    expect(idQuery("# cmx1abc")).toBe("cmx1abc");
    expect(idQuery("#abc")).toBeNull();
    expect(idQuery("insuffisance")).toBeNull();
    expect(idQuery("#abc def")).toBeNull();
  });

  it("escapes LIKE wildcards", () => {
    expect(likeContains("50%")).toBe("%50\\%%");
    expect(likeContains("a_b")).toBe("%a\\_b%");
    expect(likeContains("c\\d")).toBe("%c\\\\d%");
  });
});

describe("Algiers days", () => {
  it("a day runs from 00:00 to 24:00 in Algiers (UTC+1)", () => {
    expect(algiersDayStart("2026-12-08").toISOString()).toBe("2026-12-07T23:00:00.000Z");
    expect(algiersDayEnd("2026-12-08").toISOString()).toBe("2026-12-08T23:00:00.000Z");
  });
});

describe("saved views", () => {
  it("the workspace offers its own views only", () => {
    expect(savedViews().map((v) => v.key)).toEqual(["noExplanation", "reported"]);
    expect(savedViews(EDITOR_VIEW_KEYS).map((v) => v.key)).toEqual(["noExplanation"]);
    expect(activeSavedView({ flag: "reported" }, EDITOR_VIEW_KEYS)).toBeNull();
  });

  it("is active only when the URL has exactly its filters (search, page and tab aside)", () => {
    expect(activeSavedView({ flag: "noExplanation" })).toBe("noExplanation");
    expect(activeSavedView({ flag: "reported", tab: "all", q: "coeur", page: "2" })).toBe("reported");
    expect(activeSavedView({ flag: "reported", module: "m1" })).toBeNull();
    expect(activeSavedView({})).toBeNull();
  });
});

describe("bulk actions", () => {
  it("course change needs one shared module", () => {
    expect(sharedModule([{ moduleId: "a" }, { moduleId: "a" }])).toBe("a");
    expect(sharedModule([{ moduleId: "a" }, { moduleId: "b" }])).toBeNull();
    expect(sharedModule([])).toBeNull();
  });

  it("refuses empty, duplicate and oversized selections", () => {
    expect(bulkIdsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(bulkIdsSchema.safeParse({ ids: ["a", "a"] }).success).toBe(false);
    expect(bulkIdsSchema.safeParse({ ids: Array.from({ length: 201 }, (_, i) => `q${i}`) }).success).toBe(false);
    expect(bulkIdsSchema.safeParse({ ids: Array.from({ length: 200 }, (_, i) => `q${i}`) }).success).toBe(true);
    expect(bulkChangeCourseSchema.safeParse({ ids: ["a"], courseId: "" }).success).toBe(false);
  });
});

describe("inbox moves (reports, comments, payments)", () => {
  it("moves to the next question after one leaves, else the previous one", () => {
    expect(nextAfterRemoval(["a", "b", "c"], "b")).toBe("c");
    expect(nextAfterRemoval(["a", "b", "c"], "c")).toBe("b");
    expect(nextAfterRemoval(["a"], "a")).toBeNull();
    expect(nextAfterRemoval(["a", "b"], "zz")).toBe("a");
  });

  it("J / K stay on the ends", () => {
    expect(stepIn(["a", "b", "c"], "a", -1)).toBe("a");
    expect(stepIn(["a", "b", "c"], "a", 1)).toBe("b");
    expect(stepIn(["a", "b", "c"], "c", 1)).toBe("c");
    expect(stepIn(["a", "b"], null, 1)).toBe("a");
    expect(stepIn([], "a", 1)).toBeNull();
  });
});
