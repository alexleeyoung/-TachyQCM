import { describe, expect, it } from "vitest";

import { priceGapNote, priceGaps } from "@/lib/admin/faculties";
import { visitsOpenedBy, type VisitYear } from "@/lib/faculty/visits";
import type { LevelPrice } from "@/types/admin-faculties";

const price = (facultyId: string, facultyName: string, studyYearId: string, p: number): LevelPrice => ({
  facultyId,
  facultyName,
  studyYearId,
  price: p,
});

describe("priceGaps", () => {
  it("keeps only levels with different prices, cheapest first", () => {
    const gaps = priceGaps([
      price("alg", "Alger", "3a", 2500),
      price("ora", "Oran", "3a", 2000),
      price("alg", "Alger", "4a", 3000),
      price("ora", "Oran", "4a", 3000),
      price("alg", "Alger", "5a", 3500),
    ]);
    expect([...gaps.keys()]).toEqual(["3a"]);
    expect(gaps.get("3a")!.map((p) => p.facultyId)).toEqual(["ora", "alg"]);
  });

  it("is empty with no prices", () => {
    expect(priceGaps([]).size).toBe(0);
  });
});

describe("priceGapNote", () => {
  it("names the other faculty and this one's price", () => {
    const note = priceGapNote("3ème année", "alg", [price("alg", "Alger", "3a", 2500), price("ora", "Oran", "3a", 2000)]);
    expect(note).toBe(
      "Attention : la 3ème année coûte 2 000 DA à Oran et 2 500 DA ici. Avec les visites, les étudiants achèteront là où c'est le moins cher.",
    );
  });

  it("lists only the faculties with a different price", () => {
    const note = priceGapNote("3ème année", "alg", [
      price("alg", "Alger", "3a", 2500),
      price("ora", "Oran", "3a", 2500),
      price("cst", "Constantine", "3a", 2200),
      price("ann", "Annaba", "3a", 1800),
    ]);
    expect(note).toContain("coûte 1 800 DA à Annaba, 2 200 DA à Constantine et 2 500 DA ici.");
    expect(note).not.toContain("Oran");
  });

  it("uses « le » for Résidanat", () => {
    expect(priceGapNote("Résidanat", "alg", [price("alg", "Alger", "r", 5000), price("ora", "Oran", "r", 4000)])).toMatch(
      /^Attention : le Résidanat coûte/,
    );
  });

  it("is null when prices match or this faculty isn't in the list", () => {
    expect(priceGapNote("3ème année", "alg", [price("alg", "Alger", "3a", 2500), price("ora", "Oran", "3a", 2500)])).toBeNull();
    expect(priceGapNote("3ème année", "alg", [price("ora", "Oran", "3a", 2000)])).toBeNull();
  });
});

describe("visitsOpenedBy", () => {
  const year = (id: string, facultyId: string, level: string, extra: Partial<VisitYear> = {}): VisitYear => ({
    id,
    facultyId,
    studyYearId: level,
    isActive: true,
    unlocksAllYears: level === "res",
    slug: level === "res" ? "residanat" : level,
    name: level === "res" ? "Résidanat" : `${level[0]}ème année`,
    ...extra,
  });
  const faculties = [
    { id: "alg", name: "Alger", isActive: true, years: [year("alg-3a", "alg", "3a"), year("alg-4a", "alg", "4a"), year("alg-res", "alg", "res")] },
    { id: "ora", name: "Oran", isActive: true, years: [year("ora-3a", "ora", "3a"), year("ora-res", "ora", "res")] },
    { id: "cst", name: "Constantine", isActive: true, years: [year("cst-3a", "cst", "3a", { isActive: false })] },
    { id: "ann", name: "Annaba", isActive: false, years: [year("ann-3a", "ann", "3a")] },
  ];

  it("opens the same level in other visible faculties and visible years only", () => {
    expect(visitsOpenedBy(faculties[0].years[0], faculties)).toEqual(["3A · Oran"]);
  });

  it("opens nothing when no other faculty has the level", () => {
    expect(visitsOpenedBy(faculties[0].years[1], faculties)).toEqual([]);
  });

  it("Résidanat opens Résidanat only, never the other years elsewhere", () => {
    expect(visitsOpenedBy(faculties[0].years[2], faculties)).toEqual(["Résidanat · Oran"]);
  });
});
