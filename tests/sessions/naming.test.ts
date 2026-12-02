import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, type QuestionFilters } from "@/lib/sessions/filters";
import { SESSION_NAME_MAX, buildSessionName, dedupeName } from "@/lib/sessions/naming";

const MODULES = [
  { name: "Cardiologie", courses: [{ id: "hta", name: "HTA" }, { id: "ic", name: "Insuffisance cardiaque" }, { id: "valv", name: "Valvulopathies" }] },
  { name: "Pneumologie", courses: [{ id: "asthme", name: "Asthme" }, { id: "bpco", name: "BPCO" }] },
  { name: "Gastro-entérologie", courses: [{ id: "cirrhose", name: "Cirrhose" }] },
];

const name = (over: Partial<QuestionFilters>) => buildSessionName(MODULES, { ...EMPTY_FILTERS, ...over });

describe("buildSessionName", () => {
  it("names one module by its courses", () => {
    expect(name({ courseIds: ["hta"] })).toBe("Cardiologie · HTA");
    expect(name({ courseIds: ["hta", "ic"] })).toBe("Cardiologie · HTA + 1 cours");
    expect(name({ courseIds: ["hta", "ic", "valv"] })).toBe("Cardiologie · Tout le module");
  });

  it("names several modules", () => {
    expect(name({ courseIds: ["hta", "asthme"] })).toBe("Cardiologie + Pneumologie");
    expect(name({ courseIds: ["hta", "asthme", "cirrhose"] })).toBe("Cardiologie + 2 modules");
  });

  it("adds the pool and the year range", () => {
    expect(name({ courseIds: ["hta"], pool: "MISTAKES", yearFrom: 2018, yearTo: 2024 })).toBe("Mes erreurs · Cardiologie · HTA · 2018–2024");
    expect(name({ courseIds: ["hta"], yearFrom: 2020 })).toBe("Cardiologie · HTA · depuis 2020");
    expect(name({ courseIds: ["hta"], yearFrom: 2024, yearTo: 2024 })).toBe("Cardiologie · HTA · 2024");
  });

  it("has a fallback without courses", () => {
    expect(name({})).toBe("Nouvelle session");
  });
});

describe("dedupeName", () => {
  it("keeps a free name and numbers taken ones", () => {
    expect(dedupeName("Cardio", [])).toBe("Cardio");
    expect(dedupeName("Cardio", ["Cardio"])).toBe("Cardio (2)");
    expect(dedupeName("Cardio", ["Cardio", "Cardio (2)"])).toBe("Cardio (3)");
  });

  it("stays under the maximum length", () => {
    const long = "x".repeat(SESSION_NAME_MAX);
    expect(dedupeName(long, [long]).length).toBeLessThanOrEqual(SESSION_NAME_MAX);
  });
});
