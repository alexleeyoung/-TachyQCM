import { describe, expect, it } from "vitest";

import { applyOrder, moveItem } from "@/lib/admin/reorder";
import { EXAM_TABLE } from "@/lib/admin/exams";
import { structureTabFromParams } from "@/lib/admin/structure-tabs";
import { isTableFiltered, pageWindow, tableStateFromParams, tableStateToSearch } from "@/lib/admin/table-url";
import { facultyYearFieldsSchema, levelFieldsSchema } from "@/lib/validations/admin/structure";

const rows = [
  { id: "a", sortOrder: 1 },
  { id: "b", sortOrder: 2 },
  { id: "c", sortOrder: 5 },
];

describe("moveItem", () => {
  it("swaps the order values of the two neighbours only", () => {
    expect(moveItem(rows, "b", "up")).toEqual([
      { id: "b", sortOrder: 1 },
      { id: "a", sortOrder: 2 },
    ]);
    expect(moveItem(rows, "b", "down")).toEqual([
      { id: "b", sortOrder: 5 },
      { id: "c", sortOrder: 2 },
    ]);
  });

  it("refuses impossible moves", () => {
    expect(moveItem(rows, "a", "up")).toEqual([]);
    expect(moveItem(rows, "c", "down")).toEqual([]);
    expect(moveItem(rows, "zz", "up")).toEqual([]);
  });

  it("renumbers when order values are equal, returning only the changed rows", () => {
    const flat = [
      { id: "a", sortOrder: 0 },
      { id: "b", sortOrder: 0 },
      { id: "c", sortOrder: 0 },
    ];
    expect(moveItem(flat, "c", "up")).toEqual([
      { id: "c", sortOrder: 1 },
      { id: "b", sortOrder: 2 },
    ]);
  });

  it("applyOrder re-sorts the list with the updates", () => {
    const next = applyOrder(rows, moveItem(rows, "c", "up"));
    expect(next.map((r) => r.id)).toEqual(["a", "c", "b"]);
  });
});

describe("table URL state", () => {
  it("reads valid values and drops the rest", () => {
    const state = tableStateFromParams(
      { q: "  oran ", sort: "year", page: "3", size: "50", period: "P2,BAD,P2" },
      EXAM_TABLE,
    );
    expect(state).toMatchObject({ q: "oran", sort: "year", page: 3, size: 50 });
    expect(state.filters.period).toEqual(["P2"]);
  });

  it("falls back to the defaults", () => {
    const state = tableStateFromParams({ sort: "nope", page: "-2", size: "7" }, EXAM_TABLE);
    expect(state).toMatchObject({ q: "", sort: "recent", page: 1, size: 25 });
    expect(state.filters.kind).toEqual([]);
    expect(isTableFiltered(state)).toBe(false);
  });

  it("round-trips through the query string, defaults left out", () => {
    const state = tableStateFromParams({ q: "alger", kind: "EXTERNAT", page: "2" }, EXAM_TABLE);
    const search = tableStateToSearch(state, EXAM_TABLE, { view: "table" });
    expect(search).toBe("?view=table&q=alger&kind=EXTERNAT&page=2");
    const back = tableStateFromParams(Object.fromEntries(new URLSearchParams(search)), EXAM_TABLE);
    expect(back).toEqual(state);
    expect(isTableFiltered(back)).toBe(true);
  });

  it("clamps the page window", () => {
    expect(pageWindow(36, 2, 25)).toMatchObject({ page: 2, pageCount: 2, skip: 25, from: 26, to: 36 });
    expect(pageWindow(36, 9, 25)).toMatchObject({ page: 2, skip: 25 });
    expect(pageWindow(0, 1, 25)).toMatchObject({ page: 1, pageCount: 1, from: 0, to: 0 });
  });

  it("reads the structure tab", () => {
    expect(structureTabFromParams({ tab: "modules" })).toBe("modules");
    expect(structureTabFromParams({ tab: "sources" })).toBe("years");
    expect(structureTabFromParams({ tab: "x" })).toBe("years");
    expect(structureTabFromParams({})).toBe("years");
  });
});

describe("structure validation", () => {
  it("accepts a price as a string of digits, without a launch price", () => {
    expect(facultyYearFieldsSchema.parse({ priceDzd: "4500", isActive: true, launch: false, promoPriceDzd: "3000" })).toEqual({
      priceDzd: 4500,
      isActive: true,
      promoPriceDzd: null,
      promoEndsAt: null,
    });
  });

  it("refuses negative or decimal prices", () => {
    expect(facultyYearFieldsSchema.safeParse({ priceDzd: -1, isActive: true, launch: false }).success).toBe(false);
    expect(facultyYearFieldsSchema.safeParse({ priceDzd: 10.5, isActive: true, launch: false }).success).toBe(false);
  });

  it("trims and normalises a level, slug in lowercase", () => {
    expect(levelFieldsSchema.parse({ name: "  3ème   année ", slug: " 3A " })).toEqual({ name: "3ème année", slug: "3a" });
    expect(levelFieldsSchema.safeParse({ name: "3ème année", slug: "3 a" }).success).toBe(false);
  });
});
