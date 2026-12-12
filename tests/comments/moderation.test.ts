import { describe, expect, it } from "vitest";

import {
  banText,
  banUntil,
  commentStatus,
  commentTabFromParams,
  commentsPath,
  FOREVER,
  isBanned,
  isRepeatSpam,
  mainCommentReason,
  moderationActions,
  moderationKeyAction,
  queueSummary,
  removedText,
  shouldAutoHide,
  sortQueueItems,
  type QueueOrderItem,
} from "@/lib/comments/moderation";

describe("auto-hide", () => {
  it("hides at 5 alerts, or at once for staff", () => {
    expect(shouldAutoHide(4, false)).toBe(false);
    expect(shouldAutoHide(5, false)).toBe(true);
    expect(shouldAutoHide(1, true)).toBe(true);
  });
});

describe("commentStatus", () => {
  const at = new Date();
  it("reads the four states", () => {
    expect(commentStatus({ hiddenAt: null, hiddenById: null, deletedAt: null })).toBe("visible");
    expect(commentStatus({ hiddenAt: at, hiddenById: null, deletedAt: null })).toBe("pending");
    expect(commentStatus({ hiddenAt: at, hiddenById: "u1", deletedAt: null })).toBe("hidden");
    expect(commentStatus({ hiddenAt: at, hiddenById: "u1", deletedAt: at })).toBe("deleted");
  });
  it("tells the author why it was removed", () => {
    expect(removedText("WRONG_INFO")).toBe("Ton commentaire a été retiré : Information fausse.");
    expect(removedText("bogus")).toBe("Ton commentaire a été retiré : Autre.");
  });
});

describe("reasons", () => {
  it("picks the most reported reason, the most serious on a tie", () => {
    expect(mainCommentReason({})).toBeNull();
    expect(mainCommentReason({ SPAM: 1, SPOILER: 3 })).toBe("SPOILER");
    expect(mainCommentReason({ SPAM: 2, INSULT: 2 })).toBe("INSULT");
  });
});

describe("bans", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  it("computes the end of a ban", () => {
    expect(banUntil("7d", now).toISOString()).toBe("2026-12-19T10:00:00.000Z");
    expect(banUntil("30d", now).toISOString()).toBe("2027-01-11T10:00:00.000Z");
    expect(banUntil("forever", now)).toBe(FOREVER);
  });
  it("is banned only before the end", () => {
    expect(isBanned(null, now)).toBe(false);
    expect(isBanned("2026-12-19T10:00:00Z", now)).toBe(true);
    expect(isBanned("2026-12-12T09:00:00Z", now)).toBe(false);
  });
  it("words the composer notice", () => {
    expect(banText(FOREVER)).toBe("Tu ne peux plus commenter.");
    expect(banText("2026-12-19T10:00:00Z")).toMatch(/^Tu ne peux plus commenter jusqu'au \d\d\/12\/2026\.$/);
  });
});

describe("copy-paste spam", () => {
  it("allows the same body twice an hour, refuses the third", () => {
    expect(isRepeatSpam(1)).toBe(false);
    expect(isRepeatSpam(2)).toBe(true);
  });
});

describe("inbox", () => {
  const item = (id: string, over: Partial<QueueOrderItem>): QueueOrderItem => ({
    id,
    status: "visible",
    reportCount: 1,
    oldestReportAt: "2026-12-10T00:00:00Z",
    createdAt: "2026-12-01T00:00:00Z",
    handledAt: null,
    ...over,
  });

  it("puts hidden comments first, then most alerts, then waiting longest", () => {
    const sorted = sortQueueItems("reported", [
      item("a", { reportCount: 3 }),
      item("b", { status: "pending", reportCount: 5 }),
      item("c", { reportCount: 3, oldestReportAt: "2026-12-01T00:00:00Z" }),
    ]);
    expect(sorted.map((i) => i.id)).toEqual(["b", "c", "a"]);
  });

  it("lists everything newest first", () => {
    const sorted = sortQueueItems("all", [item("a", {}), item("b", { createdAt: "2026-12-05T00:00:00Z" })]);
    expect(sorted.map((i) => i.id)).toEqual(["b", "a"]);
  });

  it("reads the tab and builds the links", () => {
    expect(commentTabFromParams({ tab: "hidden" })).toBe("hidden");
    expect(commentTabFromParams({ tab: "nope" })).toBe("reported");
    expect(commentsPath("oran", { tab: "all" })).toBe("/admin/oran/comments?tab=all");
    expect(commentsPath("oran", {}, "editor")).toBe("/redaction/oran/comments");
  });

  it("maps keys, never while typing", () => {
    const key = (k: string, typing = false) => moderationKeyAction({ key: k, ctrlKey: false, metaKey: false, altKey: false, typing });
    expect(key("J")).toBe("next");
    expect(key("g")).toBe("keep");
    expect(key("m", true)).toBeNull();
    expect(moderationKeyAction({ key: "g", ctrlKey: true, metaKey: false, altKey: false, typing: false })).toBeNull();
  });

  it("offers the right decisions", () => {
    expect(moderationActions("visible", 0)).toEqual({ keep: false, hide: true, remove: true });
    expect(moderationActions("pending", 5)).toEqual({ keep: true, hide: true, remove: true });
    expect(moderationActions("hidden", 0)).toEqual({ keep: true, hide: false, remove: true });
    expect(moderationActions("deleted", 0)).toEqual({ keep: false, hide: false, remove: false });
  });

  it("words the summary", () => {
    expect(queueSummary({ reported: 1, hidden: 0 })).toBe("1 commentaire signalé · 0 masqué");
    expect(queueSummary({ reported: 3, hidden: 2 })).toBe("3 commentaires signalés · 2 masqués");
  });
});
