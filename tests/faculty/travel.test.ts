import { describe, expect, it } from "vitest";

import { arrivedAt } from "@/lib/faculty/paths";
import {
  ARRIVE_MS,
  MAX_MS,
  arrivalDelay,
  closeDelay,
  isPlainClick,
  startsTravel,
  travelTexts,
  type Travel,
} from "@/lib/faculty/travel";

const alger = { id: "f-alg", slug: "alger", name: "Alger", code: "ALG", color: "red" };
const oran = { id: "f-ora", slug: "oran", name: "Oran", code: "ORA", color: "teal" };

const visit: Travel = {
  from: alger,
  to: oran,
  level: { name: "3ème année", via: "visit", fromFacultyName: "Alger" },
};

describe("travelTexts", () => {
  it("names the destination and the visit's source", () => {
    expect(travelTexts(visit)).toEqual({
      walking: "En route vers Oran…",
      arrived: "Bienvenue à Oran",
      detail: "3ème année · via Alger",
    });
  });

  it("has no second line for a faculty the student subscribes to", () => {
    const home: Travel = { from: oran, to: alger, level: { name: "3ème année", via: "direct", fromFacultyName: null } };
    expect(travelTexts(home).detail).toBeNull();
    expect(travelTexts({ ...home, level: null }).arrived).toBe("Bienvenue à Alger");
  });
});

describe("arrivalDelay", () => {
  it("waits for the walk, at once when skipped or reduced", () => {
    expect(arrivalDelay(200, { skipped: false, reduced: false })).toBe(ARRIVE_MS - 200);
    expect(arrivalDelay(ARRIVE_MS + 50, { skipped: false, reduced: false })).toBe(0);
    expect(arrivalDelay(200, { skipped: true, reduced: false })).toBe(0);
    expect(arrivalDelay(200, { skipped: false, reduced: true })).toBe(0);
  });
});

describe("closeDelay", () => {
  const plain = { skipped: false, reduced: false };

  it("waits for the new page until the hard limit", () => {
    expect(closeDelay(500, { ...plain, arrived: false })).toBe(MAX_MS - 500);
    expect(closeDelay(MAX_MS + 1, { ...plain, arrived: false })).toBe(0);
  });

  it("never closes before the walk is done", () => {
    expect(closeDelay(300, { ...plain, arrived: true })).toBe(ARRIVE_MS - 300);
    expect(closeDelay(2500, { ...plain, arrived: true })).toBe(0);
  });

  it("closes as soon as the page is there when skipped or with reduced motion", () => {
    expect(closeDelay(300, { skipped: true, reduced: false, arrived: true })).toBe(0);
    expect(closeDelay(300, { skipped: false, reduced: true, arrived: true })).toBe(0);
    expect(closeDelay(300, { skipped: true, reduced: false, arrived: false })).toBe(MAX_MS - 300);
  });
});

describe("isPlainClick / startsTravel", () => {
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

  it("only plays for a plain click in this tab", () => {
    expect(isPlainClick(click)).toBe(true);
    expect(isPlainClick({ ...click, ctrlKey: true })).toBe(false);
    expect(isPlainClick({ ...click, metaKey: true })).toBe(false);
    expect(isPlainClick({ ...click, button: 1 })).toBe(false);
  });

  it("never for the current faculty", () => {
    expect(startsTravel("f-alg", "f-alg")).toBe(false);
    expect(startsTravel("f-alg", "f-ora")).toBe(true);
  });
});

describe("arrivedAt", () => {
  it("matches the faculty segment only", () => {
    expect(arrivedAt("/oran/dashboard", "oran")).toBe(true);
    expect(arrivedAt("/oran", "oran")).toBe(true);
    expect(arrivedAt("/oranais/dashboard", "oran")).toBe(false);
    expect(arrivedAt("/alger/dashboard", "oran")).toBe(false);
  });
});
