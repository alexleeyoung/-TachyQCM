import { describe, expect, it } from "vitest";

import { leavingTo, type LinkClick } from "@/lib/leave-guard";

const here = new URL("https://tachyqcm.test/settings/profile");
const click = (over: Partial<LinkClick>): LinkClick => ({ href: "/alger/dashboard", target: null, download: false, button: 0, modified: false, ...over });

describe("leavingTo", () => {
  it("catches a plain click to another page of the app", () => {
    expect(leavingTo(click({}), here)?.pathname).toBe("/alger/dashboard");
    expect(leavingTo(click({ href: "/settings/notifications" }), here)?.pathname).toBe("/settings/notifications");
  });

  it("catches a link to another site", () => {
    expect(leavingTo(click({ href: "https://example.com/" }), here)?.origin).toBe("https://example.com");
  });

  it("lets through clicks that keep the page", () => {
    expect(leavingTo(click({ href: "/settings/profile" }), here)).toBeNull();
    expect(leavingTo(click({ href: "#bio" }), here)).toBeNull();
  });

  it("lets through new tabs, downloads, other buttons and non-web links", () => {
    expect(leavingTo(click({ target: "_blank" }), here)).toBeNull();
    expect(leavingTo(click({ modified: true }), here)).toBeNull();
    expect(leavingTo(click({ button: 1 }), here)).toBeNull();
    expect(leavingTo(click({ download: true }), here)).toBeNull();
    expect(leavingTo(click({ href: "mailto:contact@tachyqcm.test" }), here)).toBeNull();
    expect(leavingTo(click({ href: null }), here)).toBeNull();
  });
});
