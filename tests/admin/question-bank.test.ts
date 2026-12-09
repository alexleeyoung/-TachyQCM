import { describe, expect, it } from "vitest";

import {
  activeSavedView,
  algiersDayEnd,
  algiersDayStart,
  bankStateFromParams,
  bankStateToSearch,
  bankStatus,
  bankTabFromParams,
  bulkCounts,
  daysAgo,
  EDITOR_VIEW_KEYS,
  editorBankTabFromParams,
  editorBankTabLabels,
  idQuery,
  isAwaitingReview,
  isReadyForReview,
  likeContains,
  nextAfterRemoval,
  readyAfterSave,
  reviewKeyAction,
  savedViews,
  sendableCount,
  sharedModule,
  stepIn,
  validDay,
} from "@/lib/admin/question-bank";
import { bulkChangeCourseSchema, bulkIdsSchema, sendBackSchema } from "@/lib/validations/admin/question-bank";

const NOW = new Date("2026-12-08T10:00:00Z");

describe("bank tabs and status", () => {
  it("reads the tab, all by default", () => {
    expect(bankTabFromParams({})).toBe("all");
    expect(bankTabFromParams({ tab: "review" })).toBe("review");
    expect(bankTabFromParams({ tab: "trash" })).toBe("trash");
    expect(bankTabFromParams({ tab: "bogus" })).toBe("all");
  });

  it("a sent-back question is a draft with a comment; a ready draft is in review", () => {
    expect(bankStatus({ status: "PUBLISHED", reviewNote: null, ready: true })).toBe("published");
    expect(bankStatus({ status: "DRAFT", reviewNote: null, ready: false })).toBe("draft");
    expect(bankStatus({ status: "DRAFT", reviewNote: null, ready: true })).toBe("review");
    expect(bankStatus({ status: "DRAFT", reviewNote: "Corrige B", ready: false })).toBe("sentBack");
  });

  it("only live ready drafts without a comment wait for review", () => {
    expect(isAwaitingReview({ status: "DRAFT", reviewNote: null, deletedAt: null, ready: true })).toBe(true);
    expect(isAwaitingReview({ status: "DRAFT", reviewNote: null, deletedAt: null, ready: false })).toBe(false);
    expect(isAwaitingReview({ status: "DRAFT", reviewNote: "x", deletedAt: null, ready: true })).toBe(false);
    expect(isAwaitingReview({ status: "PUBLISHED", reviewNote: null, deletedAt: null, ready: true })).toBe(false);
    expect(isAwaitingReview({ status: "DRAFT", reviewNote: null, deletedAt: NOW, ready: true })).toBe(false);
  });
});

describe("Prête à relire (redaction part 2)", () => {
  it("a sub admin's draft is ready once sent; admins' and orphan drafts always are", () => {
    expect(isReadyForReview({ readyForReviewAt: null, authorRole: "SUB_ADMIN" })).toBe(false);
    expect(isReadyForReview({ readyForReviewAt: NOW, authorRole: "SUB_ADMIN" })).toBe(true);
    expect(isReadyForReview({ readyForReviewAt: null, authorRole: "ADMIN" })).toBe(true);
    expect(isReadyForReview({ readyForReviewAt: null, authorRole: null })).toBe(true);
  });

  it("saving keeps a ready draft ready, sends on request, and sends a fixed sent-back draft", () => {
    const earlier = new Date("2026-12-01T08:00:00Z");
    expect(readyAfterSave({ readyForReviewAt: earlier, wasSentBack: false, sendToReview: false }, NOW)).toBe(earlier);
    expect(readyAfterSave({ readyForReviewAt: null, wasSentBack: false, sendToReview: false }, NOW)).toBeNull();
    expect(readyAfterSave({ readyForReviewAt: null, wasSentBack: false, sendToReview: true }, NOW)).toBe(NOW);
    expect(readyAfterSave({ readyForReviewAt: null, wasSentBack: true, sendToReview: false }, NOW)).toBe(NOW);
  });

  it("bulk send counts only working drafts", () => {
    expect(
      sendableCount([
        { status: "DRAFT", reviewNote: null, ready: false },
        { status: "DRAFT", reviewNote: null, ready: true },
        { status: "DRAFT", reviewNote: "x", ready: false },
        { status: "PUBLISHED", reviewNote: null, ready: false },
      ]),
    ).toBe(1);
  });

  it("workspace tabs and views", () => {
    expect(editorBankTabFromParams({ tab: "sentBack" })).toBe("sentBack");
    expect(editorBankTabFromParams({ tab: "review" })).toBe("all");
    expect(editorBankTabLabels({ all: 4, sentBack: 2, trash: 0 }).sentBack).toBe("Renvoyées (2)");
    expect(savedViews(NOW, EDITOR_VIEW_KEYS).map((v) => v.key)).toEqual(["noExplanation", "oldDrafts"]);
    const old = savedViews(NOW).find((v) => v.key === "oldDrafts")!;
    expect(activeSavedView(old.params, NOW, EDITOR_VIEW_KEYS)).toBe("oldDrafts");
    expect(activeSavedView({ flag: "reported" }, NOW, EDITOR_VIEW_KEYS)).toBeNull();
  });
});

describe("bank URL state", () => {
  it("keeps known values, drops unknown ones and bad dates", () => {
    const state = bankStateFromParams({
      q: "  insuffisance  ",
      type: "QCM,CASE,XYZ",
      status: "sentBack,bogus",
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
    expect(state.filters.status).toEqual(["sentBack"]);
    expect(state.filters.flag).toEqual(["noExplanation", "reported"]);
    expect(state.filters.kind).toEqual(["RESIDANAT"]);
    expect(state.filters.module).toEqual(["m1", "m2"]);
    expect(state.dates).toEqual({ createdFrom: null, createdTo: "2026-11-30", updatedFrom: null, updatedTo: null });
    expect(state.sort).toBe("updated");
    expect(state.page).toBe(3);
    expect(state.size).toBe(50);
  });

  it("writes the state back, defaults left out", () => {
    const state = bankStateFromParams({ status: "draft", updatedTo: "2026-12-01", sort: "oldest" });
    expect(bankStateToSearch(state, { tab: "all" })).toBe("?tab=all&updatedTo=2026-12-01&status=draft&sort=oldest");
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

  it("counts days back from now in Algiers time", () => {
    expect(daysAgo(NOW, 0)).toBe("2026-12-08");
    expect(daysAgo(NOW, 8)).toBe("2026-11-30");
    // 23:30 UTC is already the next day in Algiers
    expect(daysAgo(new Date("2026-12-08T23:30:00Z"), 0)).toBe("2026-12-09");
  });
});

describe("saved views", () => {
  const views = savedViews(NOW);

  it("drafts older than 7 days: created on or before 8 days ago, oldest first", () => {
    expect(views.find((v) => v.key === "oldDrafts")?.params).toEqual({ status: "draft,review", createdTo: "2026-11-30", sort: "oldest" });
  });

  it("is active only when the URL has exactly its filters (search, page and tab aside)", () => {
    expect(activeSavedView({ flag: "noExplanation" }, NOW)).toBe("noExplanation");
    expect(activeSavedView({ flag: "reported", tab: "all", q: "coeur", page: "2" }, NOW)).toBe("reported");
    expect(activeSavedView({ status: "draft,review", createdTo: "2026-11-30", sort: "oldest" }, NOW)).toBe("oldDrafts");
    expect(activeSavedView({ flag: "reported", module: "m1" }, NOW)).toBeNull();
    expect(activeSavedView({}, NOW)).toBeNull();
  });
});

describe("bulk actions", () => {
  it("course change needs one shared module", () => {
    expect(sharedModule([{ moduleId: "a" }, { moduleId: "a" }])).toBe("a");
    expect(sharedModule([{ moduleId: "a" }, { moduleId: "b" }])).toBeNull();
    expect(sharedModule([])).toBeNull();
  });

  it("counts what publish and unpublish would change", () => {
    expect(bulkCounts([{ status: "DRAFT" }, { status: "PUBLISHED" }, { status: "DRAFT" }])).toEqual({ drafts: 2, published: 1 });
  });

  it("refuses empty, duplicate and oversized selections", () => {
    expect(bulkIdsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(bulkIdsSchema.safeParse({ ids: ["a", "a"] }).success).toBe(false);
    expect(bulkIdsSchema.safeParse({ ids: Array.from({ length: 201 }, (_, i) => `q${i}`) }).success).toBe(false);
    expect(bulkIdsSchema.safeParse({ ids: Array.from({ length: 200 }, (_, i) => `q${i}`) }).success).toBe(true);
    expect(bulkChangeCourseSchema.safeParse({ ids: ["a"], courseId: "" }).success).toBe(false);
  });
});

describe("review queue", () => {
  const key = (k: string, extra: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; typing: boolean }> = {}) =>
    reviewKeyAction({ key: k, ctrlKey: false, metaKey: false, altKey: false, typing: false, ...extra });

  it("maps J / K / Enter / R, never while typing or with a modifier", () => {
    expect(key("j")).toBe("next");
    expect(key("K")).toBe("previous");
    expect(key("Enter")).toBe("publish");
    expect(key("r")).toBe("sendBack");
    expect(key("x")).toBeNull();
    expect(key("Enter", { typing: true })).toBeNull();
    expect(key("r", { ctrlKey: true })).toBeNull();
  });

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

  it("a send back needs a comment", () => {
    const base = { id: "q1", expectedUpdatedAt: NOW.toISOString() };
    expect(sendBackSchema.safeParse({ ...base, note: "   " }).success).toBe(false);
    expect(sendBackSchema.safeParse({ ...base, note: "Corrige la proposition B." }).success).toBe(true);
  });
});
