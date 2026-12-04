import { describe, expect, it, vi } from "vitest";

import { formatCode, formatCodeInput, normalizeCode, redeemCodeSchema } from "@/lib/subscriptions/codes";
import { redeemCodeWith, type RedeemDeps, type RedeemOps } from "@/lib/subscriptions/redeem";

describe("code normalization", () => {
  it.each([
    ["tq-7k2p-9xwd", "TQ-7K2P-9XWD"],
    ["TQ7K2P9XWD", "TQ-7K2P-9XWD"],
    ["  tq 7k2p 9xwd ", "TQ-7K2P-9XWD"],
  ])("normalizes %j", (raw, expected) => {
    expect(normalizeCode(raw)).toBe(expected);
    expect(redeemCodeSchema.safeParse({ code: raw }).success).toBe(true);
  });

  it.each(["TQ-7K2P", "TQ-7K2P-9XWD-1", "TQ-7K2P-9XW!", ""])("rejects %j", (raw) => {
    expect(redeemCodeSchema.safeParse({ code: raw }).success).toBe(false);
  });

  it("reads the faculty format, with or without dashes", () => {
    expect(normalizeCode("tq-alg-7k2p-9xwd")).toBe("TQ-ALG-7K2P-9XWD");
    expect(normalizeCode(" TQALG7K2P9XWD ")).toBe("TQ-ALG-7K2P-9XWD");
    expect(redeemCodeSchema.safeParse({ code: "tqalg7k2p9xwd" }).success).toBe(true);
    // The faculty part is letters only
    expect(redeemCodeSchema.safeParse({ code: "TQ-A1G-7K2P-9XWD" }).success).toBe(false);
  });

  it("builds a code from the faculty code and 8 random characters", () => {
    expect(formatCode("ALG", "7k2p9xwd")).toBe("TQ-ALG-7K2P-9XWD");
    expect(() => formatCode("AL", "7K2P9XWD")).toThrow();
    expect(() => formatCode("ALG", "7K2P")).toThrow();
  });

  it("formats while typing and never goes past a full code", () => {
    expect(formatCodeInput("tq7")).toBe("TQ-7");
    expect(formatCodeInput("tq7k2p9x")).toBe("TQ-7K2P-9X");
    expect(formatCodeInput("tq-7k2p-9xwd-extra")).toBe("TQ-7K2P-9XWD");
    expect(formatCodeInput("t q/7")).toBe("TQ-7");
  });
});

const now = new Date("2026-12-02T10:00:00Z");

function deps(claim: Awaited<ReturnType<RedeemOps["claimCode"]>>, verified = true, startsAt = now) {
  const grant = vi.fn(async () => ({ startsAt, expiresAt: new Date(startsAt.getTime() + 365 * 86_400_000) }));
  const ops: RedeemOps = { claimCode: vi.fn(async () => claim), grant };
  const d: RedeemDeps = { isEmailVerified: async () => verified, transaction: (fn) => fn(ops) };
  return { d, ops, grant };
}

describe("redeemCodeWith", () => {
  const valid = { id: "code1", facultyYearId: "y3", yearName: "3ème année", facultyName: "Oran", facultySlug: "oran" };

  it("activates the code's own year", async () => {
    const { d, ops, grant } = deps(valid);
    const result = await redeemCodeWith("tq-7k2p-9xwd", "u1", now, d);
    expect(ops.claimCode).toHaveBeenCalledWith("TQ-7K2P-9XWD", "u1", now);
    expect(grant).toHaveBeenCalledWith("u1", "y3", "code1", now);
    expect(result).toMatchObject({ ok: true, facultyYearId: "y3", renewed: false });
  });

  it("reports a renewal when the new period starts later", async () => {
    const { d } = deps(valid, true, new Date("2026-12-20T00:00:00Z"));
    expect(await redeemCodeWith("TQ-7K2P-9XWD", "u1", now, d)).toMatchObject({ ok: true, renewed: true });
  });

  it("gives one generic answer for unknown, used or expired codes (claim count ≠ 1) and grants nothing", async () => {
    const { d, grant } = deps(null);
    expect(await redeemCodeWith("TQ-7K2P-9XWD", "u1", now, d)).toEqual({ ok: false, reason: "invalid" });
    expect(grant).not.toHaveBeenCalled();
  });

  it("refuses a badly formatted code before touching the database", async () => {
    const { d, ops } = deps(valid);
    expect(await redeemCodeWith("abc", "u1", now, d)).toEqual({ ok: false, reason: "format" });
    expect(ops.claimCode).not.toHaveBeenCalled();
  });

  it("requires a verified email", async () => {
    const { d, ops } = deps(valid, false);
    expect(await redeemCodeWith("TQ-7K2P-9XWD", "u1", now, d)).toEqual({ ok: false, reason: "unverified" });
    expect(ops.claimCode).not.toHaveBeenCalled();
  });
});
