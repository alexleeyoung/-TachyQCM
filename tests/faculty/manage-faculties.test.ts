import { describe, expect, it } from "vitest";

import { describeModulePlan, planCopy } from "@/lib/admin/copy-structure";
import {
  canDeleteFaculty,
  checkEmblemBytes,
  filterFacultyRows,
  imageSize,
  interestsCsv,
  isSlugLocked,
  maskEmail,
  NO_USAGE,
  notifyBlockReason,
  slugProblem,
  suggestCode,
  suggestSlug,
} from "@/lib/admin/faculties";
import { facultyFieldsSchema } from "@/lib/validations/admin/faculties";

describe("suggestSlug / slugProblem", () => {
  it("removes accents, lowercases and joins words with dashes", () => {
    expect(suggestSlug("Sidi Bel Abbès")).toBe("sidi-bel-abbes");
    expect(suggestSlug("  Tizi-Ouzou ")).toBe("tizi-ouzou");
    expect(suggestSlug("Béjaïa 2")).toBe("bejaia");
    expect(suggestSlug("L'Oranie")).toBe("l-oranie");
  });

  it("flags reserved words, bad characters and lengths", () => {
    expect(slugProblem("oran")).toBeNull();
    expect(slugProblem("admin")).toMatch(/réservé/);
    expect(slugProblem("dashboard")).toMatch(/réservé/);
    expect(slugProblem("a")).toMatch(/2 lettres/);
    expect(slugProblem("oran-")).not.toBeNull();
    expect(slugProblem("oran--est")).not.toBeNull();
    expect(slugProblem("oran2")).not.toBeNull();
  });

  it("is enforced by the form schema", () => {
    const base = { name: "Oran", fullName: "Faculté de médecine d'Oran", code: "ora", color: "teal" };
    expect(facultyFieldsSchema.safeParse({ ...base, slug: "Oran" }).data?.slug).toBe("oran");
    expect(facultyFieldsSchema.safeParse({ ...base, slug: "admin" }).success).toBe(false);
    expect(facultyFieldsSchema.safeParse({ ...base, slug: "oran" }).data?.code).toBe("ORA");
    expect(facultyFieldsSchema.safeParse({ ...base, slug: "oran", color: "orange" }).success).toBe(false);
  });
});

describe("suggestCode", () => {
  it("takes the first three letters", () => {
    expect(suggestCode("Oran", [])).toBe("ORA");
    expect(suggestCode("Sétif", [])).toBe("SET");
    expect(suggestCode("Sidi Bel Abbès", [])).toBe("SID");
  });

  it("moves to the next free variant from the name's letters", () => {
    expect(suggestCode("Annaba", ["ANN"])).toBe("ANA");
    expect(suggestCode("Annaba", ["ANN", "ANA"])).toBe("ANB");
    expect(suggestCode("Alger", ["alg"])).toBe("ALE");
  });

  it("falls back to any letters when the name is used up", () => {
    const code = suggestCode("Oo", []);
    expect(code).toMatch(/^[A-Z]{3}$/);
    expect(code.startsWith("OO")).toBe(true);
    const taken = ["ORA", "ORN", "OAN"];
    expect(taken).not.toContain(suggestCode("Oran", taken));
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("ahmed@gmail.com")).toBe("a***@gmail.com");
    expect(maskEmail("b@x.dz")).toBe("b***@x.dz");
    expect(maskEmail("nobody")).toBe("***");
  });
});

describe("interests CSV and Prévenir rules", () => {
  it("writes a header and defuses formulas", () => {
    const csv = interestsCsv([
      { email: "a@b.dz", createdAt: new Date("2026-12-01T10:00:00Z"), notifiedAt: null },
      { email: "=cmd@x.dz", createdAt: new Date("2026-12-02T10:00:00Z"), notifiedAt: new Date("2026-12-03T10:00:00Z") },
    ]).split("\r\n");
    expect(csv[0]).toBe("email,inscrit_le,prevenu_le");
    expect(csv[1]).toBe("a@b.dz,2026-12-01T10:00:00.000Z,");
    expect(csv[2].startsWith("'=cmd@x.dz,")).toBe(true);
  });

  it("needs an active faculty, an open year and people waiting", () => {
    expect(notifyBlockReason({ isActive: false, openYears: 1, pending: 3 })).toMatch(/visible/);
    expect(notifyBlockReason({ isActive: true, openYears: 0, pending: 3 })).toMatch(/année/);
    expect(notifyBlockReason({ isActive: true, openYears: 1, pending: 0 })).toMatch(/déjà/);
    expect(notifyBlockReason({ isActive: true, openYears: 1, pending: 3 })).toBeNull();
  });
});

describe("locks and delete", () => {
  it("locks the slug on content, subscriptions or codes and refuses delete on any use", () => {
    expect(isSlugLocked(NO_USAGE)).toBe(false);
    expect(isSlugLocked({ ...NO_USAGE, sessions: 2 })).toBe(false);
    expect(isSlugLocked({ ...NO_USAGE, codes: 1 })).toBe(true);
    expect(canDeleteFaculty(NO_USAGE)).toBe(true);
    expect(canDeleteFaculty({ ...NO_USAGE, receipts: 1 })).toBe(false);
  });

  it("searches name, slug and code without accents, statuses OR'ed", () => {
    const rows = [
      { name: "Sétif", slug: "setif", code: "SET", fullName: "Faculté de médecine de Sétif", isActive: true },
      { name: "Oran", slug: "oran", code: "ORA", fullName: "Faculté de médecine d'Oran", isActive: false },
    ];
    expect(filterFacultyRows(rows, "setif", []).map((r) => r.slug)).toEqual(["setif"]);
    expect(filterFacultyRows(rows, "ora", []).map((r) => r.slug)).toEqual(["oran"]);
    expect(filterFacultyRows(rows, "", ["hidden"]).map((r) => r.slug)).toEqual(["oran"]);
    expect(filterFacultyRows(rows, "", ["active", "hidden"])).toHaveLength(2);
  });
});

describe("emblem bytes", () => {
  const png = (w: number, h: number) => {
    const b = new Uint8Array(40);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(b.buffer).setUint32(16, w);
    new DataView(b.buffer).setUint32(20, h);
    return b;
  };
  const webpX = (w: number, h: number) => {
    const b = new Uint8Array(40);
    b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
    const put24 = (at: number, v: number) => b.set([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff], at);
    put24(24, w - 1);
    put24(27, h - 1);
    return b;
  };

  it("reads PNG and WebP sizes", () => {
    expect(imageSize(png(256, 256))).toEqual({ width: 256, height: 256 });
    expect(imageSize(webpX(256, 128))).toEqual({ width: 256, height: 128 });
  });

  it("accepts a square PNG / WebP and refuses the rest", () => {
    expect(checkEmblemBytes(png(256, 256)).ok).toBe(true);
    expect(checkEmblemBytes(webpX(256, 256)).ok).toBe(true);
    expect(checkEmblemBytes(png(256, 200))).toEqual({ ok: false, problem: "not_square" });
    expect(checkEmblemBytes(new TextEncoder().encode("%PDF-1.7 ..."))).toEqual({ ok: false, problem: "bad_type" });
    expect(checkEmblemBytes(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toEqual({ ok: false, problem: "bad_type" });
    const big = new Uint8Array(301 * 1024);
    big.set(png(256, 256));
    expect(checkEmblemBytes(big)).toEqual({ ok: false, problem: "too_large" });
    expect(checkEmblemBytes(new Uint8Array())).toEqual({ ok: false, problem: "empty" });
  });
});

describe("planCopy", () => {
  const source = [
    { name: "Cardiologie", courses: ["HTA", "Insuffisance cardiaque", "Endocardite"] },
    { name: "Pneumologie", courses: ["Asthme", "BPCO", "Pneumonie", "Tuberculose"] },
    { name: "Néphrologie", courses: ["IRA"] },
  ];

  it("marks new modules, added courses and nothing to add", () => {
    const target = [
      { id: "p", name: "pneumologie", courses: ["asthme"] },
      { id: "n", name: "Nephrologie", courses: ["IRA"] },
    ];
    const plan = planCopy(source, target);
    expect(plan.modules.map(describeModulePlan)).toEqual([
      "Cardiologie (3 cours) – nouveau",
      "pneumologie – existe déjà, 3 cours ajoutés",
      "Nephrologie – rien à ajouter",
    ]);
    expect(plan.newModules).toBe(1);
    expect(plan.newCourses).toBe(6);
    expect(plan.modules[1]).toMatchObject({ status: "added", targetModuleId: "p", courses: ["BPCO", "Pneumonie", "Tuberculose"] });
  });

  it("adds nothing the second time", () => {
    const after = source.map((m, i) => ({ id: String(i), ...m }));
    const plan = planCopy(source, after);
    expect(plan.newModules + plan.newCourses).toBe(0);
    expect(plan.modules.every((m) => m.status === "nothing")).toBe(true);
  });

  it("never copies a duplicate name twice", () => {
    const plan = planCopy([{ name: "Cardio", courses: ["HTA", "hta"] }, { name: "cardio", courses: ["X"] }], []);
    expect(plan.modules).toHaveLength(1);
    expect(plan.newCourses).toBe(1);
  });
});
