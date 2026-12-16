import { describe, expect, it } from "vitest";

import {
  buildFavoritesIndex,
  computeFavoritesFacets,
  EMPTY_FAVORITES_FILTERS,
  favoritesSessionName,
  favoritesStateFromParams,
  favoritesStateToSearch,
  favoritesStepFromParams,
  filterFavorites,
  isFiltered,
  summarizeFavoriteModules,
  toggleValue,
} from "@/lib/favorites";
import type { FavoriteRow } from "@/types/favorites";

function row(over: Partial<FavoriteRow>): FavoriteRow {
  return {
    questionId: "q",
    kind: "QCM",
    moduleId: "cardio",
    moduleName: "Cardiologie",
    courseName: "Insuffisance cardiaque",
    examLabel: "Cardiologie 2024 · P2 · Externat",
    excerpt: "Concernant l'insuffisance cardiaque gauche :",
    note: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    ...over,
  };
}

const rows = [
  row({ questionId: "a" }),
  row({ questionId: "b", kind: "QCS", excerpt: "Le traitement de l'HTA…" }),
  row({ questionId: "c", kind: "CAS_CLINIQUE", moduleId: "pneumo", moduleName: "Pneumologie", courseName: "Asthme", excerpt: "Crise sévère" }),
  row({ questionId: "d", moduleId: "pneumo", moduleName: "Pneumologie", courseName: "BPCO", excerpt: "Spirométrie", note: "piège fréquent" }),
];
const index = buildFavoritesIndex(rows);
const ids = (list: FavoriteRow[]) => list.map((r) => r.questionId);

describe("filterFavorites", () => {
  it("keeps everything without filters", () => {
    expect(ids(filterFavorites(rows, EMPTY_FAVORITES_FILTERS, index))).toEqual(["a", "b", "c", "d"]);
  });

  it("ORs inside a filter and ANDs between filters", () => {
    const f = { ...EMPTY_FAVORITES_FILTERS, moduleIds: ["pneumo"], types: ["QCM" as const, "CAS_CLINIQUE" as const] };
    expect(ids(filterFavorites(rows, f, index))).toEqual(["c", "d"]);
    expect(ids(filterFavorites(rows, { ...f, types: ["QCS"] }, index))).toEqual([]);
  });

  it("searches every word without accents, in the note too", () => {
    expect(ids(filterFavorites(rows, { ...EMPTY_FAVORITES_FILTERS, query: "piege" }, index))).toEqual(["d"]);
    expect(ids(filterFavorites(rows, { ...EMPTY_FAVORITES_FILTERS, query: "CARDIAQUE 2024" }, index))).toEqual(["a", "b"]);
    expect(ids(filterFavorites(rows, { ...EMPTY_FAVORITES_FILTERS, query: "asthme 2019" }, index))).toEqual([]);
  });
});

describe("computeFavoritesFacets", () => {
  it("counts each chip under the other filter and the search", () => {
    const f = { ...EMPTY_FAVORITES_FILTERS, moduleIds: ["cardio"], types: ["QCS" as const] };
    const facets = computeFavoritesFacets(rows, f, index);
    expect(facets.byModule.get("cardio")).toBe(1);
    expect(facets.byModule.get("pneumo")).toBeUndefined();
    expect(facets.byType.get("QCM")).toBe(1);
    expect(facets.byType.get("QCS")).toBe(1);
    expect(facets.byType.get("CAS_CLINIQUE")).toBeUndefined();
  });
});

describe("URL state", () => {
  const modules = [
    { id: "cardio", name: "Cardiologie" },
    { id: "pneumo", name: "Pneumologie" },
  ];

  it("drops unknown modules and types", () => {
    const f = favoritesStateFromParams({ module: "pneumo,other", type: "QROC,NOPE", q: "asthme" }, modules);
    expect(f).toEqual({ moduleIds: ["pneumo"], types: ["QROC"], query: "asthme" });
  });

  it("round-trips and leaves defaults out", () => {
    expect(favoritesStateToSearch("3a", EMPTY_FAVORITES_FILTERS)).toBe("?year=3a");
    const f = { moduleIds: ["pneumo"], types: ["QCM" as const], query: " asthme " };
    const search = favoritesStateToSearch("3a", f);
    expect(favoritesStateFromParams(Object.fromEntries(new URLSearchParams(search)), modules)).toEqual({ ...f, query: "asthme" });
  });

  it("isFiltered and toggleValue", () => {
    expect(isFiltered(EMPTY_FAVORITES_FILTERS)).toBe(false);
    expect(isFiltered({ ...EMPTY_FAVORITES_FILTERS, query: "  " })).toBe(false);
    expect(toggleValue(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleValue(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("session links and names", () => {
  it("names the session with the Algiers day", () => {
    expect(favoritesSessionName(new Date("2026-12-14T23:30:00Z"))).toBe("Favoris – 15 déc.");
  });
});

describe("favorites module cards", () => {
  const mods = [
    { id: "gastro", name: "Gastrologie" },
    { id: "cardio", name: "Cardiologie" },
    { id: "pneumo", name: "Pneumologie" },
  ];

  it("summarizes modules with favorites, in the year's order", () => {
    const later = [...rows, row({ questionId: "e", moduleId: "pneumo", createdAt: "2026-12-12T08:00:00.000Z" })];
    expect(summarizeFavoriteModules(mods, later)).toEqual([
      { id: "cardio", name: "Cardiologie", index: 1, count: 2, kinds: ["QCM", "QCS"], lastAddedAt: "2026-12-10T10:00:00.000Z" },
      { id: "pneumo", name: "Pneumologie", index: 2, count: 3, kinds: ["QCM", "CAS_CLINIQUE"], lastAddedAt: "2026-12-12T08:00:00.000Z" },
    ]);
  });

  it("opens on the cards, the list once a module or every favorite is asked for", () => {
    expect(favoritesStepFromParams({}, EMPTY_FAVORITES_FILTERS)).toEqual({ view: "modules" });
    expect(favoritesStepFromParams({}, { moduleIds: ["cardio"] })).toEqual({ view: "list", all: false });
    expect(favoritesStepFromParams({ all: "1" }, { moduleIds: ["cardio"] })).toEqual({ view: "list", all: true });
  });

  it("writes the step in the URL", () => {
    const f = { ...EMPTY_FAVORITES_FILTERS, moduleIds: ["cardio"], query: "hta" };
    expect(favoritesStateToSearch("3a", f, { view: "modules" })).toBe("?year=3a");
    expect(favoritesStateToSearch("3a", f, { view: "list", all: false })).toBe("?year=3a&module=cardio&q=hta");
    expect(favoritesStateToSearch("3a", EMPTY_FAVORITES_FILTERS, { view: "list", all: true })).toBe("?year=3a&all=1");
  });
});