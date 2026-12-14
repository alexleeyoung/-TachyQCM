import { describe, expect, it } from "vitest";

import {
  CONFIRM_PATH,
  PENDING_TTL_MS,
  REPLACED_MESSAGE,
  claimsSession,
  describeSession,
  isPendingExpired,
  isSessionCurrent,
  isTakeoverRequest,
  isTokenUsable,
  pendingRedirect,
  sessionStateOf,
  signedOutPath,
  statusAfterClaim,
} from "@/lib/auth/session";

describe("deleted account", () => {
  it("a missing row is gone, whatever the role", () => {
    expect(sessionStateOf("USER", "sid-a", null)).toBe("gone");
    expect(sessionStateOf("ADMIN", "sid-a", null)).toBe("gone");
  });
  it("an existing row is active or replaced", () => {
    expect(sessionStateOf("USER", "sid-a", { activeSessionId: "sid-a" })).toBe("active");
    expect(sessionStateOf("USER", "sid-a", { activeSessionId: "sid-b" })).toBe("replaced");
    expect(sessionStateOf("SUB_ADMIN", "sid-a", { activeSessionId: null })).toBe("active");
  });
  it("each ending has its own login message", () => {
    expect(signedOutPath("gone")).toBe("/login?reason=deleted");
    expect(signedOutPath("replaced")).toBe("/login?reason=replaced");
  });
});

const NOW = 1_800_000_000_000;

describe("session label", () => {
  it("describes the device from the user agent", () => {
    expect(
      describeSession("Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"),
    ).toBe("Android – Chrome");
    expect(describeSession("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1")).toBe(
      "iPhone – Safari",
    );
    expect(describeSession("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36 Edg/131.0")).toBe(
      "Windows – Edge",
    );
    expect(describeSession(null)).toBe("Appareil – Navigateur");
  });
});

describe("claim decision at sign-in", () => {
  it("students are active only when the claim succeeded", () => {
    expect(statusAfterClaim("USER", true)).toBe("active");
    expect(statusAfterClaim("USER", false)).toBe("pending");
  });

  it("staff are never pending (decision S2)", () => {
    expect(claimsSession("ADMIN")).toBe(false);
    expect(claimsSession("SUB_ADMIN")).toBe(false);
    expect(statusAfterClaim("ADMIN", false)).toBe("active");
    expect(statusAfterClaim("SUB_ADMIN", false)).toBe("active");
  });
});

describe("pending expiry", () => {
  it("ends a pending login after 10 minutes", () => {
    expect(isPendingExpired(NOW - PENDING_TTL_MS + 1000, NOW)).toBe(false);
    expect(isPendingExpired(NOW - PENDING_TTL_MS - 1000, NOW)).toBe(true);
    expect(isPendingExpired(undefined, NOW)).toBe(true);
  });

  it("token check without the database", () => {
    expect(isTokenUsable({ id: "u", sid: "s", status: "active", verified: true }, NOW)).toBe(true);
    expect(isTokenUsable({ id: "u", sid: "s", status: "active", verified: false }, NOW)).toBe(true);
    // Tokens from before single sessions have no sid: everyone logs in once
    expect(isTokenUsable({ id: "u", status: "active", verified: true }, NOW)).toBe(false);
    // Tokens from before the verification gate have no `verified`: everyone logs in once
    expect(isTokenUsable({ id: "u", sid: "s", status: "active" }, NOW)).toBe(false);
    expect(isTokenUsable({ id: "u", sid: "s", status: "pending", pendingSince: NOW - 60_000, verified: true }, NOW)).toBe(true);
    expect(
      isTokenUsable({ id: "u", sid: "s", status: "pending", pendingSince: NOW - PENDING_TTL_MS - 1, verified: true }, NOW),
    ).toBe(false);
  });
});

describe("current session", () => {
  it("a student's sid must be the account's active one", () => {
    expect(isSessionCurrent("USER", "a", "a")).toBe(true);
    expect(isSessionCurrent("USER", "a", "b")).toBe(false);
    expect(isSessionCurrent("USER", "a", null)).toBe(false);
    expect(isSessionCurrent("USER", "", null)).toBe(false);
  });

  it("staff are always current", () => {
    expect(isSessionCurrent("ADMIN", "a", "b")).toBe(true);
    expect(isSessionCurrent("SUB_ADMIN", "a", null)).toBe(true);
  });

  it("only the takeover update is a takeover request", () => {
    expect(isTakeoverRequest({ user: { status: "active" } })).toBe(true);
    expect(isTakeoverRequest({ user: { status: "pending" } })).toBe(false);
    expect(isTakeoverRequest({ takeover: true })).toBe(false);
    expect(isTakeoverRequest(null)).toBe(false);
  });
});

describe("proxy rule for a pending token", () => {
  it("only the confirm page and the API are open", () => {
    expect(pendingRedirect(CONFIRM_PATH, "?callbackUrl=%2Falger%2Fdashboard")).toBeNull();
    expect(pendingRedirect("/api/auth/signout", "")).toBeNull();
    expect(pendingRedirect("/api/session/status", "")).toBeNull();
  });

  it("other pages go to the confirm page, keeping where the login was headed", () => {
    expect(pendingRedirect("/alger/dashboard", "?year=3a")).toBe(
      `${CONFIRM_PATH}?callbackUrl=${encodeURIComponent("/alger/dashboard?year=3a")}`,
    );
    expect(pendingRedirect("/continue", "")).toBe(`${CONFIRM_PATH}?callbackUrl=%2Fcontinue`);
    expect(pendingRedirect("/", "")).toBe(`${CONFIRM_PATH}?callbackUrl=%2F`);
  });

  it("auth pages are not a destination", () => {
    expect(pendingRedirect("/login", "?callbackUrl=x")).toBe(CONFIRM_PATH);
    expect(pendingRedirect("/register", "")).toBe(CONFIRM_PATH);
  });
});

describe("replaced message", () => {
  it("says why the device was logged out", () => {
    expect(REPLACED_MESSAGE).toContain("un seul appareil à la fois");
  });
});
