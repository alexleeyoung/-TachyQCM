import { describe, expect, it } from "vitest";

import { badgeFor, beforeCorrectionText, isBeforeCorrection, mentionOf, repliesLabel, threadOf } from "@/lib/comments/thread";

describe("threadOf", () => {
  it("attaches a reply to a reply to the same parent", () => {
    expect(threadOf({ id: "c1", parentId: null })).toBe("c1");
    expect(threadOf({ id: "r1", parentId: "c1" })).toBe("c1");
  });
});

describe("mentionOf", () => {
  it("first name and initial of the last name", () => {
    expect(mentionOf("Amine Benali")).toBe("@Amine B. ");
    expect(mentionOf("  amine  ben  ali ")).toBe("@amine A. ");
    expect(mentionOf("Amine")).toBe("@Amine ");
    expect(mentionOf("")).toBe("");
  });
});

describe("repliesLabel", () => {
  it("first load and the rest", () => {
    expect(repliesLabel(1, 0)).toBe("Voir la réponse");
    expect(repliesLabel(4, 0)).toBe("Voir les 4 réponses");
    expect(repliesLabel(4, 3)).toBe("Voir 1 autre réponse");
    expect(repliesLabel(9, 5)).toBe("Voir 4 autres réponses");
  });
});

describe("badgeFor", () => {
  const question = { createdById: "author" };
  it("team badge for admins and sub admins of the question's faculty only", () => {
    expect(badgeFor({ id: "x", role: "ADMIN", staffFacultyIds: [] }, question, "alg").team).toBe(true);
    expect(badgeFor({ id: "x", role: "SUB_ADMIN", staffFacultyIds: ["alg"] }, question, "alg").team).toBe(true);
    expect(badgeFor({ id: "x", role: "SUB_ADMIN", staffFacultyIds: ["ora"] }, question, "alg").team).toBe(false);
    expect(badgeFor({ id: "x", role: "USER", staffFacultyIds: ["alg"] }, question, "alg").team).toBe(false);
  });
  it("question author badge", () => {
    expect(badgeFor({ id: "author", role: "SUB_ADMIN", staffFacultyIds: ["alg"] }, question, "alg")).toEqual({ team: true, questionAuthor: true });
    expect(badgeFor({ id: "author", role: "USER", staffFacultyIds: [] }, { createdById: null }, "alg").questionAuthor).toBe(false);
  });
});

describe("isBeforeCorrection", () => {
  it("only comments strictly older than the change", () => {
    expect(isBeforeCorrection("2026-12-10T10:00:00Z", null)).toBe(false);
    expect(isBeforeCorrection("2026-12-10T10:00:00Z", "2026-12-12T10:00:00Z")).toBe(true);
    expect(isBeforeCorrection("2026-12-12T10:00:00Z", "2026-12-12T10:00:00Z")).toBe(false);
    expect(isBeforeCorrection(new Date("2026-12-13T10:00:00Z"), new Date("2026-12-12T10:00:00Z"))).toBe(false);
  });
  it("tag text with the date", () => {
    expect(beforeCorrectionText("2026-12-12T10:00:00Z")).toBe("Avant la modification de la correction (12/12/2026)");
  });
});
