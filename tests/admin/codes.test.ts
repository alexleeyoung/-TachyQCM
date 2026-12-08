import { describe, expect, it } from "vitest";

import {
  BATCH_TABLE,
  CODE_ALPHABET,
  batchExportHref,
  batchPath,
  batchStatus,
  codeStatus,
  codesFileName,
  codesToTable,
  defaultDeadlineDay,
  deadlineFromDay,
  displayHost,
  generateCode,
  labelFromSegment,
  labelKey,
  lastDayText,
  parseCodeQuery,
  printPages,
  queryBatches,
  suggestBatchLabel,
  type BatchRow,
} from "@/lib/admin/codes";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { CODE_PATTERN, formatCode, normalizeCode, redeemCodeSchema } from "@/lib/subscriptions/codes";
import { generateCodesSchema } from "@/lib/validations/admin/codes";

const NOW = new Date("2026-12-08T10:00:00Z");

describe("generateCode", () => {
  it("has no look-alike characters", () => {
    for (const c of ["0", "O", "1", "I", "L"]) expect(CODE_ALPHABET).not.toContain(c);
    expect(new Set(CODE_ALPHABET).size).toBe(CODE_ALPHABET.length);
  });

  it("gives 8 characters of the alphabet that formatCode and the redeem input accept", () => {
    let i = 0;
    const random = (max: number) => i++ % max;
    const body = generateCode(random);
    expect(body).toMatch(new RegExp(`^[${CODE_ALPHABET}]{8}$`));
    const code = formatCode("ORA", body);
    expect(code).toMatch(/^TQ-ORA-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(CODE_PATTERN.test(code)).toBe(true);
    expect(normalizeCode(code.toLowerCase().replace(/-/g, " "))).toBe(code);
    expect(redeemCodeSchema.safeParse({ code }).success).toBe(true);
  });

  it("uses the random source for every character", () => {
    const body = generateCode(() => CODE_ALPHABET.length - 1);
    expect(body).toBe(CODE_ALPHABET.at(-1)!.repeat(8));
  });
});

describe("statuses", () => {
  const future = new Date("2027-01-01T00:00:00Z");
  const past = new Date("2026-12-01T00:00:00Z");

  it("used wins, then the deadline; a revoke instant reads Révoqué", () => {
    expect(codeStatus({ usedAt: past, validUntil: past }, NOW)).toBe("used");
    expect(codeStatus({ usedAt: null, validUntil: future }, NOW)).toBe("available");
    expect(codeStatus({ usedAt: null, validUntil: past }, NOW)).toBe("expired");
    expect(codeStatus({ usedAt: null, validUntil: past.toISOString() }, NOW, new Set([past.getTime()]))).toBe("revoked");
  });

  it("batch: épuisé when all used, expiré when nothing is left to redeem", () => {
    expect(batchStatus({ total: 10, used: 10, expired: 0 })).toBe("exhausted");
    expect(batchStatus({ total: 10, used: 4, expired: 6 })).toBe("expired");
    expect(batchStatus({ total: 10, used: 4, expired: 2 })).toBe("running");
  });
});

describe("deadlines", () => {
  it("the picked day stays valid until midnight in Algiers", () => {
    const until = deadlineFromDay("2027-06-30");
    expect(until.toISOString()).toBe("2027-06-30T23:00:00.000Z");
    expect(lastDayText(until.toISOString())).toBe("30/06/2027");
  });

  it("defaults to 6 months later", () => {
    expect(defaultDeadlineDay(NOW)).toBe("2027-06-08");
  });

  it("the form refuses a past day, more than 1000 codes and a label with a slash", () => {
    const base = { facultyYearId: "fy1", count: 200, label: "Rentrée 2027 – 3A Oran", deadlineDay: "2099-01-01" };
    expect(generateCodesSchema.safeParse(base).success).toBe(false); // > 3 years
    const ok = { ...base, deadlineDay: defaultDeadlineDay(new Date()) };
    expect(generateCodesSchema.safeParse(ok).success).toBe(true);
    expect(generateCodesSchema.safeParse({ ...ok, deadlineDay: "2020-01-01" }).success).toBe(false);
    expect(generateCodesSchema.safeParse({ ...ok, count: 1001 }).success).toBe(false);
    expect(generateCodesSchema.safeParse({ ...ok, count: 0 }).success).toBe(false);
    expect(generateCodesSchema.safeParse({ ...ok, label: "3A/Oran" }).success).toBe(false);
    expect(generateCodesSchema.parse({ ...ok, label: "  Lot   A  " }).label).toBe("Lot A");
  });
});

describe("labels and URLs", () => {
  it("compares labels without case, accents or extra spaces", () => {
    expect(labelKey(" Rentrée  2026 ")).toBe(labelKey("rentree 2026"));
  });

  it("suggests the next free label", () => {
    expect(suggestBatchLabel("3A", "Oran", NOW, [])).toBe("Rentrée 2026 – 3A Oran");
    expect(suggestBatchLabel("3A", "Oran", NOW, ["rentree 2026 – 3a oran"])).toBe("Rentrée 2026 – 3A Oran (2)");
  });

  it("round-trips a label through its URL segment, encoded or not", () => {
    const label = "Rentrée 2026 – 3A Oran";
    const segment = batchPath("oran", label).split("/").at(-1)!;
    expect(labelFromSegment(segment)).toBe(label);
    expect(labelFromSegment(label)).toBe(label);
    expect(batchPath("oran", null)).toBe("/admin/oran/codes/-");
    expect(labelFromSegment("-")).toBeNull();
    expect(batchExportHref("oran", label)).toBe(`/api/admin/codes/${segment}/export?faculty=oran`);
  });
});

describe("queryBatches", () => {
  const row = (over: Partial<BatchRow>): BatchRow => ({
    label: "Lot",
    facultyYearIds: ["y3"],
    levels: "3A",
    total: 100,
    used: 10,
    expired: 0,
    validUntil: "2027-06-01T00:00:00.000Z",
    createdAt: "2026-10-01T00:00:00.000Z",
    creator: null,
    status: "running",
    ...over,
  });
  const rows = [
    row({ label: "Rentrée 2026 – 3A Oran", createdAt: "2026-09-01T00:00:00.000Z" }),
    row({ label: "Promo Résidanat", facultyYearIds: ["yr"], status: "expired", createdAt: "2026-11-01T00:00:00.000Z" }),
    row({ label: null, used: 100, status: "exhausted", createdAt: "2026-01-01T00:00:00.000Z" }),
  ];

  it("searches without accents, filters by level and status, newest first", () => {
    const all = queryBatches(rows, tableStateFromParams({}, BATCH_TABLE));
    expect(all.rows.map((r) => r.label)).toEqual(["Promo Résidanat", "Rentrée 2026 – 3A Oran", null]);
    expect(queryBatches(rows, tableStateFromParams({ q: "residanat" }, BATCH_TABLE)).total).toBe(1);
    expect(queryBatches(rows, tableStateFromParams({ q: "sans lot" }, BATCH_TABLE)).rows[0].label).toBeNull();
    const y3 = queryBatches(rows, tableStateFromParams({ year: "y3" }, BATCH_TABLE));
    expect(y3.total).toBe(2);
    expect(y3.counts.status).toEqual({ running: 1, exhausted: 1, expired: 0 });
    expect(y3.counts.year).toEqual({ y3: 2, yr: 1 });
    expect(queryBatches(rows, tableStateFromParams({ status: "expired,exhausted" }, BATCH_TABLE)).total).toBe(2);
  });
});

describe("export and print", () => {
  it("writes one CSV row per code with the faculty year, last day, status and link", () => {
    const table = codesToTable(
      [{ code: "TQ-ORA-7K2P-9XWD", yearLabel: "3A · Oran", validUntil: "2027-06-30T23:00:00.000Z", status: "available" }],
      "https://tachyqcm.com/oran/subscription#code",
    );
    expect(table).toEqual([
      ["Code", "Année", "Valable jusqu'au", "Statut", "Lien"],
      ["TQ-ORA-7K2P-9XWD", "3A · Oran", "30/06/2027", "Disponible", "https://tachyqcm.com/oran/subscription#code"],
    ]);
    expect(codesFileName("Rentrée 2026 – 3A Oran")).toBe("codes-rentree-2026-3a-oran");
    expect(codesFileName(null)).toBe("codes-sans-lot");
  });

  it("puts 10 cards per A4 page", () => {
    const pages = printPages(Array.from({ length: 23 }, (_, i) => i));
    expect(pages.map((p) => p.length)).toEqual([10, 10, 3]);
    expect(displayHost("https://tachyqcm.com/", "oran")).toBe("tachyqcm.com/oran");
  });
});

describe("parseCodeQuery", () => {
  it("reads the faculty from a new code, none from an old one", () => {
    expect(parseCodeQuery("tq ora 7k2p 9xwd")).toEqual({ ok: true, code: "TQ-ORA-7K2P-9XWD", format: "new", facultyCode: "ORA" });
    expect(parseCodeQuery("TQ7K2P9XWD")).toEqual({ ok: true, code: "TQ-7K2P-9XWD", format: "old", facultyCode: null });
    expect(parseCodeQuery("hello")).toEqual({ ok: false });
  });
});
