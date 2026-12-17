import { describe, expect, it, vi } from "vitest";

import { detectImageType, receiptFormSchema, rejectReceiptSchema, rejectionMessage } from "@/lib/subscriptions/receipts";
import { approveProofWith, type ApproveOps } from "@/lib/subscriptions/review";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);

describe("detectImageType", () => {
  it("recognizes JPEG, PNG and WebP from their first bytes", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))?.mime).toBe("image/jpeg");
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.mime).toBe("image/png");
    expect(detectImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))?.mime).toBe("image/webp");
  });

  it("rejects a PDF renamed .jpg and an empty file", () => {
    expect(detectImageType(bytes(0x25, 0x50, 0x44, 0x46))).toBeNull(); // %PDF
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});

describe("receipt form", () => {
  it("accepts a receipt with only the year", () => {
    const result = receiptFormSchema.safeParse({ facultyYearId: "y3" });
    expect(result.success && result.data).toEqual({ facultyYearId: "y3", note: null, paidOn: null });
  });

  it("parses the optional fields", () => {
    const result = receiptFormSchema.safeParse({ facultyYearId: "y3", note: " payé à la poste ", paidOn: "2026-12-01" });
    expect(result.success && result.data.note).toBe("payé à la poste");
    expect(result.success && result.data.paidOn?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("rejects a bad date and a missing year", () => {
    expect(receiptFormSchema.safeParse({ facultyYearId: "y3", paidOn: "01/12/2026" }).success).toBe(false);
    expect(receiptFormSchema.safeParse({ facultyYearId: "" }).success).toBe(false);
  });

  it("requires a known rejection reason", () => {
    expect(rejectReceiptSchema.safeParse({ proofId: "p1", reason: "Montant incorrect" }).success).toBe(true);
    expect(rejectReceiptSchema.safeParse({ proofId: "p1", reason: "Pas content" }).success).toBe(false);
    expect(rejectionMessage("Autre", "reçu de 2024")).toBe("Autre : reçu de 2024");
  });
});

describe("approveProofWith", () => {
  const now = new Date("2026-12-02T10:00:00Z");

  function ops() {
    let pending = true;
    const o: ApproveOps = {
      // Behaves like the real atomic claim: only the first call finds it PENDING
      claimPending: vi.fn(async () => {
        if (!pending) return null;
        pending = false;
        return { userId: "u1", facultyYearId: "y3" };
      }),
      grant: vi.fn(async () => ({ id: "s1", startsAt: now, expiresAt: new Date("2027-12-02T10:00:00Z") })),
      audit: vi.fn(async () => undefined),
      notify: vi.fn(async () => undefined),
    };
    return o;
  }

  it("grants the year once even when approved twice", async () => {
    const o = ops();
    const [first, second] = [await approveProofWith("p1", "admin", now, o), await approveProofWith("p1", "admin", now, o)];
    expect(first).toMatchObject({ ok: true, userId: "u1" });
    expect(second).toEqual({ ok: false, reason: "not_pending" });
    expect(o.grant).toHaveBeenCalledTimes(1);
    expect(o.audit).toHaveBeenCalledTimes(1);
  });

  it("notifies the student once, on the new period", async () => {
    const o = ops();
    await approveProofWith("p1", "admin", now, o);
    await approveProofWith("p1", "admin", now, o);
    expect(o.notify).toHaveBeenCalledTimes(1);
    expect(o.notify).toHaveBeenCalledWith("s1", "admin", now);
  });

  it("approves a deleted account's receipt without a subscription", async () => {
    const o = ops();
    o.claimPending = vi.fn(async () => ({ userId: null, facultyYearId: "y3" }));
    expect(await approveProofWith("p1", "admin", now, o)).toEqual({ ok: true, userId: null, expiresAt: null });
    expect(o.grant).not.toHaveBeenCalled();
    expect(o.notify).not.toHaveBeenCalled();
  });
});
