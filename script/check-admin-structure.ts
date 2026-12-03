// Admin structure checks: npm run admin-structure:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed): study year edit / hide / reorder, source CRUD / reorder,
// blocked delete, audit rows, stale-form refusal. Everything it changes is put
// back and its audit rows are deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AdminError } from "@/lib/admin/action-result";
import { SOURCE_TABLE } from "@/lib/admin/structure-tabs";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { prisma } from "@/lib/prisma";
import { getAccessibleStudyYearIds } from "@/server/access";
import * as structure from "@/server/admin/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

// Writes to the database: dev branch only. Runs before the first query
// (importing the Prisma client doesn't connect).
assertDemoSeedAllowed();

const CHECK_SOURCE = "Check – source temporaire";
let failures = 0;
const startedAt = new Date();

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refusedWith(promise: Promise<unknown>, message?: string): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof AdminError && (!message || error.message.includes(message));
  }
}

async function auditCount(actorId: string, entityType: string, entityId: string) {
  return prisma.auditLog.count({ where: { actorId, entityType, entityId, createdAt: { gte: startedAt } } });
}

async function checkYears(adminId: string) {
  console.log("Study years");
  const years = await structure.listStudyYearsAdmin();
  expect("lists the 7 study years in order", years.length === 7 && years.every((y, i) => i === 0 || y.sortOrder >= years[i - 1].sortOrder));

  const now = new Date();
  const year = [...years].sort((a, b) => b.activeSubscribers - a.activeSubscribers)[0];
  const direct = await prisma.subscription.findMany({
    where: { studyYearId: year.id, startsAt: { lte: now }, expiresAt: { gt: now } },
    distinct: ["userId"],
    select: { userId: true },
  });
  expect(`active subscribers of ${year.name} match (${year.activeSubscribers})`, direct.length === year.activeSubscribers);

  const original = { name: year.name, priceDzd: year.priceDzd, isActive: year.isActive };
  try {
    // Price change: saved, audited, offered at the new price
    await structure.updateStudyYear(adminId, year.id, { ...original, priceDzd: original.priceDzd + 100 }, original);
    const offered = await prisma.studyYear.findFirst({ where: { id: year.id, isActive: true }, select: { priceDzd: true } });
    expect("new price saved and offered", offered?.priceDzd === original.priceDzd + 100);
    expect("price change audited", (await auditCount(adminId, "study_year", year.id)) === 1);

    // A form loaded before that change is refused
    expect(
      "stale form refused",
      await refusedWith(structure.updateStudyYear(adminId, year.id, { ...original, name: "X" }, original), "entre-temps"),
    );

    // Hidden: no longer offered, subscribers keep access
    await structure.setStudyYearActive(adminId, year.id, false);
    const offers = await prisma.studyYear.findMany({ where: { isActive: true }, select: { id: true } });
    expect("hidden year leaves the offers", !offers.some((o) => o.id === year.id));
    if (direct[0] && !year.unlocksAllYears) {
      const access = await getAccessibleStudyYearIds(direct[0].userId);
      expect("its subscriber keeps access", access.includes(year.id));
    }
  } finally {
    await prisma.studyYear.update({ where: { id: year.id }, data: original });
  }

  // Reorder: down then up gives the original order back
  const before = years.map((y) => y.id).join();
  await structure.moveStudyYear(adminId, years[0].id, "down");
  const moved = await structure.listStudyYearsAdmin();
  expect("move down swaps the first two years", moved[0].id === years[1].id && moved[1].id === years[0].id);
  await structure.moveStudyYear(adminId, years[0].id, "up");
  expect("move up restores the order", (await structure.listStudyYearsAdmin()).map((y) => y.id).join() === before);
  expect("first year can't move up (no change)", (await structure.moveStudyYear(adminId, years[0].id, "up"), true));
}

async function checkSources(adminId: string) {
  console.log("Sources");
  const state = tableStateFromParams({}, SOURCE_TABLE);
  const page = await structure.listSourcesAdmin(state);
  const used = page.rows.find((s) => s.examsCount > 0);
  expect("lists sources with exam counts", page.total > 0 && used !== undefined);

  const filtered = await structure.listSourcesAdmin(tableStateFromParams({ kind: "INTERNAT" }, SOURCE_TABLE));
  expect("kind filter", filtered.rows.length === page.kindCounts.INTERNAT && filtered.rows.every((s) => s.kind === "INTERNAT"));

  if (used) {
    const blocked = await structure.deleteSource(adminId, used.id);
    expect(`used source can't be deleted (${used.examsCount} exams)`, !blocked.ok && blocked.examsCount === used.examsCount);
  }

  const { id } = await structure.createSource(adminId, { name: CHECK_SOURCE, kind: "INTERNAT", sortOrder: 999 });
  expect("source created and audited", (await auditCount(adminId, "source", id)) === 1);
  expect(
    "duplicate name refused (case-insensitive)",
    await refusedWith(structure.createSource(adminId, { name: CHECK_SOURCE.toUpperCase(), kind: "EXTERNAT", sortOrder: 0 }), "déjà"),
  );

  const loaded = { name: CHECK_SOURCE, kind: "INTERNAT" as const, sortOrder: 999 };
  await structure.updateSource(adminId, id, { ...loaded, kind: "RESIDANAT" }, loaded);
  const updated = await prisma.source.findUniqueOrThrow({ where: { id }, select: { kind: true } });
  expect("source updated", updated.kind === "RESIDANAT");
  expect("stale source form refused", await refusedWith(structure.updateSource(adminId, id, loaded, loaded), "entre-temps"));

  await structure.moveSource(adminId, id, "up");
  const all = await prisma.source.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
  expect("source moved up one place", all[all.length - 2]?.id === id);

  const deleted = await structure.deleteSource(adminId, id);
  expect("unused source deleted", deleted.ok && (await prisma.source.count({ where: { id } })) === 0);
  expect("create, update, moves and delete all audited", (await auditCount(adminId, "source", id)) >= 4);
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const sourceOrder = await prisma.source.findMany({ select: { id: true, sortOrder: true } });
  const yearOrder = await prisma.studyYear.findMany({ select: { id: true, sortOrder: true } });
  try {
    await checkYears(admin.id);
    await checkSources(admin.id);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    // Put back the orders that changed, remove the temporary source and this run's audit rows
    // (one statement at a time: a long batch transaction times out on a slow network)
    const years = await prisma.studyYear.findMany({ select: { id: true, sortOrder: true } });
    for (const y of yearOrder) {
      if (years.find((n) => n.id === y.id)?.sortOrder !== y.sortOrder) {
        await prisma.studyYear.update({ where: { id: y.id }, data: { sortOrder: y.sortOrder } });
      }
    }
    const sources = await prisma.source.findMany({ select: { id: true, sortOrder: true } });
    for (const s of sourceOrder) {
      if (sources.find((n) => n.id === s.id)?.sortOrder !== s.sortOrder) {
        await prisma.source.update({ where: { id: s.id }, data: { sortOrder: s.sortOrder } });
      }
    }
    await prisma.source.deleteMany({ where: { name: CHECK_SOURCE } });
    await prisma.auditLog.deleteMany({
      where: { actorId: admin.id, entityType: { in: ["study_year", "source"] }, createdAt: { gte: startedAt } },
    });
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin structure checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
