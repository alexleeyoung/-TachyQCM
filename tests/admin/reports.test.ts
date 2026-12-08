import { describe, expect, it } from "vitest";

import {
  keptReportParams,
  mainReason,
  reportEditorPath,
  reportKeyAction,
  reportsBackPath,
  reportStateFromParams,
  reportTabFromParams,
  reportTabLabels,
  sortReportGroups,
  suspectOption,
  suspectText,
  type PriorityItem,
} from "@/lib/admin/reports";
import { isWorkNavActive, workNavFor } from "@/lib/work-navigation";

const group = (questionId: string, over: Partial<PriorityItem> = {}): PriorityItem => ({
  questionId,
  reasons: { TYPO: 1 },
  count: 1,
  oldestAt: "2026-12-01T10:00:00.000Z",
  ...over,
});

const key = (k: string, extra: Partial<{ ctrlKey: boolean; typing: boolean }> = {}) =>
  reportKeyAction({ key: k, ctrlKey: false, metaKey: false, altKey: false, typing: false, ...extra });

describe("reports inbox: priority", () => {
  it("puts wrong-answer reports first, then the most reported, then the oldest", () => {
    const sorted = sortReportGroups("open", [
      group("typo-many", { reasons: { TYPO: 9 }, count: 9 }),
      group("wrong-one", { reasons: { WRONG_ANSWER: 1 }, count: 1 }),
      group("wrong-three", { reasons: { WRONG_ANSWER: 1, TYPO: 2 }, count: 3 }),
      group("typo-old", { oldestAt: "2026-11-01T10:00:00.000Z" }),
      group("typo-new", { oldestAt: "2026-12-05T10:00:00.000Z" }),
    ]);
    expect(sorted.map((g) => g.questionId)).toEqual(["wrong-three", "wrong-one", "typo-many", "typo-old", "typo-new"]);
  });

  it("lists closed tabs by latest closing and suspects by share", () => {
    const closed = sortReportGroups("fixed", [group("a", { handledAt: "2026-12-01T00:00:00.000Z" }), group("b", { handledAt: "2026-12-03T00:00:00.000Z" })]);
    expect(closed.map((g) => g.questionId)).toEqual(["b", "a"]);
    const suspects = sortReportGroups("suspect", [group("a", { suspect: { share: 62 } }), group("b", { suspect: { share: 80 } })]);
    expect(suspects.map((g) => g.questionId)).toEqual(["b", "a"]);
  });

  it("picks the main reason (most reports, the most urgent on a tie)", () => {
    expect(mainReason({ TYPO: 3, WRONG_ANSWER: 1 })).toBe("TYPO");
    expect(mainReason({ TYPO: 2, WRONG_ANSWER: 2 })).toBe("WRONG_ANSWER");
    expect(mainReason({ OTHER: 1, IMAGE_MISSING: 1 })).toBe("IMAGE_MISSING");
    expect(mainReason({})).toBeNull();
  });
});

describe("reports inbox: suspect questions (G5)", () => {
  it("flags a wrong option chosen by most of at least 20 answers", () => {
    expect(suspectOption({ total: 40, byLabel: { A: 20, B: 61, C: 19 } }, ["A"])).toEqual({ label: "B", share: 61, total: 40 });
    expect(suspectOption({ total: 40, byLabel: { A: 20, B: 60 } }, ["A"])).toEqual({ label: "B", share: 60, total: 40 });
  });

  it("ignores correct options, small shares and few answers", () => {
    expect(suspectOption({ total: 40, byLabel: { A: 90, B: 10 } }, ["A"])).toBeNull();
    expect(suspectOption({ total: 40, byLabel: { A: 41, B: 59 } }, ["A"])).toBeNull();
    expect(suspectOption({ total: 19, byLabel: { B: 100 } }, ["A"])).toBeNull();
    expect(suspectOption(null, ["A"])).toBeNull();
  });

  it("keeps the most chosen wrong option (QCM: several can pass)", () => {
    expect(suspectOption({ total: 30, byLabel: { C: 70, D: 85 } }, ["A"])?.label).toBe("D");
    expect(suspectText({ label: "B", share: 61 })).toBe("61 % ont choisi B (marquée fausse)");
  });
});

describe("reports inbox: URL, links and keys", () => {
  it("reads the tab and the filters, dropping unknown values", () => {
    expect(reportTabFromParams({ tab: "rejected" })).toBe("rejected");
    expect(reportTabFromParams({ tab: "nope" })).toBe("open");
    const state = reportStateFromParams({ reason: "WRONG_ANSWER,BAD", kind: "RESIDANAT,X", level: "y1", author: "u1,u1" });
    expect(state.filters.reason).toEqual(["WRONG_ANSWER"]);
    expect(state.filters.kind).toEqual(["RESIDANAT"]);
    expect(state.filters.level).toEqual(["y1"]);
    expect(state.filters.author).toEqual(["u1"]);
  });

  it("keeps the filters (not the selection) when switching tab", () => {
    expect(keptReportParams({ reason: "TYPO", module: "m1", id: "q1", tab: "fixed" })).toEqual({
      q: null,
      reason: "TYPO",
      level: null,
      module: "m1",
      kind: null,
      author: null,
    });
    expect(reportTabLabels({ open: 14, fixed: 3, rejected: 1, suspect: 2 })).toEqual({
      open: "Ouverts (14)",
      fixed: "Corrigés",
      rejected: "Rejetés",
      suspect: "Suspectes (2)",
    });
  });

  it("goes to the editor and back to the same question", () => {
    expect(reportEditorPath("oran", "q7")).toBe("/admin/oran/questions/q7?from=reports");
    expect(reportsBackPath("oran", "q7")).toBe("/admin/oran/reports?id=q7&saved=1");
  });

  it("maps J / K / E / F / R, never while typing or with a modifier", () => {
    expect(key("j")).toBe("next");
    expect(key("K")).toBe("previous");
    expect(key("e")).toBe("edit");
    expect(key("f")).toBe("fixed");
    expect(key("R")).toBe("reject");
    expect(key("f", { typing: true })).toBeNull();
    expect(key("f", { ctrlKey: true })).toBeNull();
    expect(key("x")).toBeNull();
  });

  it("shows Signalements in the faculty's Suivi section, with the reports badge", () => {
    const suivi = workNavFor("admin", "ADMIN", "oran").find((s) => s.title === "Suivi");
    const item = suivi?.items.find((i) => i.label === "Signalements");
    expect(item).toMatchObject({ href: "/admin/oran/reports", ready: true, badge: "reports" });
    expect(isWorkNavActive("/admin/oran/reports", item!)).toBe(true);
  });
});
