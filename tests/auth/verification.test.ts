import { describe, expect, it } from "vitest";

import {
  VERIFY_WAIT_PATH,
  isVerificationRefresh,
  needsEmailVerification,
  verificationRedirect,
  verifyWaitPath,
} from "@/lib/auth/verification";

describe("email verification gate", () => {
  it("blocks unverified students only", () => {
    expect(needsEmailVerification("USER", false)).toBe(true);
    expect(needsEmailVerification("USER", undefined)).toBe(true);
    expect(needsEmailVerification("USER", true)).toBe(false);
    expect(needsEmailVerification("ADMIN", false)).toBe(false);
    expect(needsEmailVerification("SUB_ADMIN", false)).toBe(false);
  });

  it("sends student and account pages to the waiting screen, keeping the target", () => {
    expect(verificationRedirect("/alger/dashboard", "?year=3a")).toBe(
      `${VERIFY_WAIT_PATH}?callbackUrl=${encodeURIComponent("/alger/dashboard?year=3a")}`,
    );
    expect(verificationRedirect("/oran/sessions/abc", "")).toContain("callbackUrl=%2Foran%2Fsessions%2Fabc");
    expect(verificationRedirect("/settings/profile", "")).not.toBeNull();
  });

  it("leaves public, auth and API pages open", () => {
    for (const path of ["/", "/alger", "/verify-email", VERIFY_WAIT_PATH, "/login", "/api/session/status", "/continue"]) {
      expect(verificationRedirect(path, "")).toBeNull();
    }
  });

  it("builds the waiting screen URL without unsafe targets", () => {
    expect(verifyWaitPath()).toBe(VERIFY_WAIT_PATH);
    expect(verifyWaitPath("/oran/subscription")).toBe(`${VERIFY_WAIT_PATH}?callbackUrl=%2Foran%2Fsubscription`);
    expect(verifyWaitPath("https://evil.example")).toBe(VERIFY_WAIT_PATH);
    expect(verifyWaitPath("//evil.example")).toBe(VERIFY_WAIT_PATH);
    expect(verifyWaitPath("/", { failed: true })).toBe(`${VERIFY_WAIT_PATH}?callbackUrl=%2F&failed=1`);
    expect(verifyWaitPath(null, { failed: true })).toBe(`${VERIFY_WAIT_PATH}?failed=1`);
  });

  it("recognises the refresh request only in its exact shape", () => {
    expect(isVerificationRefresh({ user: { verified: true } })).toBe(true);
    expect(isVerificationRefresh({ user: { verified: "true" } })).toBe(false);
    expect(isVerificationRefresh({ user: { status: "active" } })).toBe(false);
    expect(isVerificationRefresh(null)).toBe(false);
  });
});
