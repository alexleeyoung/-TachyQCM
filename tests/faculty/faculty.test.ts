import { describe, expect, it } from "vitest";

import { currentPrice } from "@/lib/faculty/price";
import { isValidFacultySlug, RESERVED_SLUGS } from "@/lib/faculty/slug";
import { examLabel } from "@/lib/sessions/exams";
import { kindLabel, SOURCE_KIND_LABELS, SOURCE_KINDS } from "@/lib/sessions/filters";

describe("faculty slugs", () => {
  it("accepts lowercase words joined by dashes", () => {
    expect(isValidFacultySlug("alger")).toBe(true);
    expect(isValidFacultySlug("tizi-ouzou")).toBe(true);
    expect(isValidFacultySlug("sidi-bel-abbes")).toBe(true);
  });

  it("refuses bad shapes", () => {
    for (const slug of ["", "a", "Alger", "alger-", "-alger", "tizi--ouzou", "sétif", "oran2", "x".repeat(41)]) {
      expect(isValidFacultySlug(slug), slug).toBe(false);
    }
  });

  it("refuses the app's own routes", () => {
    for (const slug of ["admin", "dashboard", "login", "sessions", "api", "redaction", "subscription"]) {
      expect(RESERVED_SLUGS.has(slug)).toBe(true);
      expect(isValidFacultySlug(slug), slug).toBe(false);
    }
  });
});

describe("currentPrice", () => {
  const end = new Date("2026-12-23T00:00:00Z");
  const year = { priceDzd: 4500, promoPriceDzd: 2900, promoEndsAt: end };

  it("applies the launch price before its end", () => {
    expect(currentPrice(year, new Date("2026-12-03T00:00:00Z"))).toEqual({ price: 2900, regularPrice: 4500, promoEndsAt: end });
  });

  it("stops exactly at the end", () => {
    expect(currentPrice(year, end)).toEqual({ price: 4500, regularPrice: 4500, promoEndsAt: null });
    expect(currentPrice(year, new Date("2027-01-01T00:00:00Z")).price).toBe(4500);
  });

  it("uses the regular price without a launch price", () => {
    expect(currentPrice({ priceDzd: 4500, promoPriceDzd: null, promoEndsAt: null }, new Date()).price).toBe(4500);
  });
});

describe("exam kinds", () => {
  it("has Externat and Résidanat only", () => {
    expect(SOURCE_KINDS).toEqual(["EXTERNAT", "RESIDANAT"]);
    expect(SOURCE_KIND_LABELS).toEqual({ EXTERNAT: "Externat", RESIDANAT: "Résidanat" });
    expect(kindLabel("RESIDANAT")).toBe("Résidanat");
  });

  it("labels an exam by its kind instead of a city", () => {
    expect(examLabel({ kind: "RESIDANAT", examYear: 2025, period: "SYNTHESE" })).toBe("2025 · Synthèse · Résidanat");
  });
});
