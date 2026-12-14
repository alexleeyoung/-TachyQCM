import { describe, expect, it } from "vitest";

import { canConfirmDeletion, canDeleteOwnAccount, daysLeft, deleteWordMatches } from "@/lib/auth/delete-account";
import { summarizeAudit } from "@/lib/admin/audit";

const DAY = 24 * 60 * 60 * 1000;

describe("delete my account", () => {
  it("only students delete their own account (D2)", () => {
    expect(canDeleteOwnAccount("USER")).toBe(true);
    expect(canDeleteOwnAccount("SUB_ADMIN")).toBe(false);
    expect(canDeleteOwnAccount("ADMIN")).toBe(false);
  });

  it("accepts SUPPRIMER in any case with spaces (D1)", () => {
    expect(deleteWordMatches("SUPPRIMER")).toBe(true);
    expect(deleteWordMatches("  supprimer ")).toBe(true);
    expect(deleteWordMatches("supprime")).toBe(false);
    expect(deleteWordMatches("")).toBe(false);
  });

  it("enables the button once the password or the word is typed", () => {
    expect(canConfirmDeletion(true, "")).toBe(false);
    expect(canConfirmDeletion(true, "x")).toBe(true);
    expect(canConfirmDeletion(false, "x")).toBe(false);
    expect(canConfirmDeletion(false, "Supprimer")).toBe(true);
  });

  it("counts the days left, rounded up, never negative", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    expect(daysLeft(new Date(now.getTime() + 30 * DAY), now)).toBe(30);
    expect(daysLeft(new Date(now.getTime() + 1000), now)).toBe(1);
    expect(daysLeft(new Date(now.getTime() - DAY), now)).toBe(0);
  });

  it("audit log sentence for a self delete", () => {
    const row = {
      id: "a",
      actorId: null,
      action: "DELETE" as const,
      entityType: "user",
      entityId: "u1",
      facultyId: null,
      before: { email: "amine@example.com", self: true },
      after: null,
      createdAt: "2026-12-14T10:00:00.000Z",
    };
    const sentence = summarizeAudit(row as Parameters<typeof summarizeAudit>[0], {} as Parameters<typeof summarizeAudit>[1]);
    expect(sentence).toBe("a supprimé son compte amine@example.com");
  });
});
