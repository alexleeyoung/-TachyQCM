import { describe, expect, it } from "vitest";

import { nextLevelText, reputationLevel } from "@/lib/comments/reputation";
import {
  actorsText,
  badgeText,
  discussionPath,
  isKindOn,
  mergeUnread,
  notificationText,
  replyRecipients,
  THREAD_FANOUT,
} from "@/lib/notifications/rules";

describe("mergeUnread", () => {
  it("adds a new person and shows them as the latest actor", () => {
    const row = mergeUnread({ actorId: "a", actorIds: ["a"], actorCount: 1 }, "b");
    expect(row).toEqual({ actorId: "b", actorIds: ["a", "b"], actorCount: 2 });
  });

  it("counts the same person once", () => {
    const row = mergeUnread({ actorId: "b", actorIds: ["a", "b"], actorCount: 2 }, "a");
    expect(row).toEqual({ actorId: "a", actorIds: ["a", "b"], actorCount: 2 });
  });

  it("100 votes make one row of 100 people", () => {
    let row = { actorId: "u0" as string | null, actorIds: ["u0"], actorCount: 1 };
    for (let i = 1; i < 100; i++) row = mergeUnread(row, `u${i}`);
    expect(row.actorCount).toBe(100);
    expect(notificationText({ kind: "COMMENT_UPVOTE", actorName: "Amine B.", actorCount: row.actorCount, onReply: false, reason: null })).toBe(
      "Amine B. et 99 autres ont trouvé ton commentaire utile",
    );
  });
});

describe("replyRecipients", () => {
  it("notifies the comment's author and earlier repliers, never the replier", () => {
    expect(replyRecipients({ replierId: "r", rootAuthorId: "a", participantIds: ["x", "r", "a", "x", "y"], team: false })).toEqual([
      { userId: "a", kind: "COMMENT_REPLY" },
      { userId: "x", kind: "THREAD_REPLY" },
      { userId: "y", kind: "THREAD_REPLY" },
    ]);
  });

  it("uses the team kind when the team replies", () => {
    expect(replyRecipients({ replierId: "s", rootAuthorId: "a", participantIds: [], team: true })).toEqual([{ userId: "a", kind: "TEAM_REPLY" }]);
  });

  it("an author replying under their own comment notifies only the others", () => {
    expect(replyRecipients({ replierId: "a", rootAuthorId: "a", participantIds: ["x"], team: false })).toEqual([{ userId: "x", kind: "THREAD_REPLY" }]);
  });

  it("caps the thread fan-out", () => {
    const many = Array.from({ length: 300 }, (_, i) => `p${i}`);
    const out = replyRecipients({ replierId: "r", rootAuthorId: "a", participantIds: many, team: false });
    expect(out.length).toBeLessThanOrEqual(THREAD_FANOUT + 2);
  });
});

describe("texts", () => {
  it("names one or several people", () => {
    expect(actorsText("Sara K.", 1)).toBe("Sara K.");
    expect(actorsText("Sara K.", 2)).toBe("Sara K. et 1 autre");
    expect(actorsText(null, 1)).toBe("Un étudiant");
  });

  it("speaks of a reply when the comment is one", () => {
    expect(notificationText({ kind: "COMMENT_REPLY", actorName: "Sara K.", actorCount: 1, onReply: true, reason: null })).toBe(
      "Sara K. a répondu à ta réponse",
    );
  });

  it("team kinds never name the staff member", () => {
    expect(notificationText({ kind: "COMMENT_REMOVED", actorName: "Admin", actorCount: 1, onReply: false, reason: "SPAM" })).toBe(
      "L'équipe TachyQCM a retiré ton commentaire : Spam ou publicité",
    );
    expect(notificationText({ kind: "COMMENT_PINNED", actorName: "Admin", actorCount: 1, onReply: false, reason: null })).toContain("épinglé");
  });

  it("badge, kinds and links", () => {
    expect(badgeText(3)).toBe("3");
    expect(badgeText(42)).toBe("9+");
    expect(isKindOn(["COMMENT_UPVOTE"], "COMMENT_UPVOTE")).toBe(false);
    expect(isKindOn([], "THREAD_REPLY")).toBe(true);
    expect(discussionPath("oran", "q1", "c1")).toBe("/oran/questions/q1/discussion?comment=c1");
    expect(discussionPath("oran", "q1")).toBe("/oran/questions/q1/discussion");
  });
});

describe("reputation", () => {
  it("levels at 10, 50 and 200", () => {
    expect(reputationLevel(9)).toBeNull();
    expect(reputationLevel(10)).toBe("Contributeur");
    expect(reputationLevel(49)).toBe("Contributeur");
    expect(reputationLevel(50)).toBe("Contributeur confirmé");
    expect(reputationLevel(200)).toBe("Référence");
  });

  it("says how far the next level is", () => {
    expect(nextLevelText(7)).toBe("Encore 3 ▲ pour devenir Contributeur");
    expect(nextLevelText(60)).toBe("Encore 140 ▲ pour devenir Référence");
    expect(nextLevelText(250)).toBeNull();
  });
});
