// Admin structure checks: npm run admin-structure:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed): Alger's years (price, hide, stale form), global level
// order, audit rows. Everything it changes is put back and its audit rows are
// deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AdminError } from "@/lib/admin/action-result";
import { prisma } from "@/lib/prisma";
import { getAccessibleFacultyYearIds } from "@/server/access";
import * as faculties from "@/server/admin/faculties";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

// Writes to the database: dev branch only. Runs before the first query
// (importing the Prisma client doesn't connect).
assertDemoSeedAllowed();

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

async function checkYears(adminId: string, facultyId: string) {
  console.log("Faculty years (Alger)");
  const rows = await faculties.listFacultyYearsAdmin(facultyId);
  expect("lists the 7 levels in order", rows.length === 7 && rows.every((r, i) => i === 0 || r.level.sortOrder >= rows[i - 1].level.sortOrder));

  const opened = rows.filter((r) => r.year !== null);
  const row = [...opened].sort((a, b) => b.year!.activeSubscribers - a.year!.activeSubscribers)[0];
  if (!row?.year) throw new Error("Alger has no opened year: run `npm run seed:demo` first");
  const year = row.year;

  const now = new Date();
  const direct = await prisma.subscription.findMany({
    where: { facultyYearId: year.id, startsAt: { lte: now }, expiresAt: { gt: now } },
    distinct: ["userId"],
    select: { userId: true },
  });
  expect(`active subscribers of ${row.level.name} match (${year.activeSubscribers})`, direct.length === year.activeSubscribers);

  const original = {
    priceDzd: year.priceDzd,
    isActive: year.isActive,
    promoPriceDzd: year.promoPriceDzd,
    promoEndsAt: year.promoEndsAt ? new Date(year.promoEndsAt) : null,
  };
  try {
    // Price change: saved, audited, offered at the new price
    const changed = { ...original, priceDzd: original.priceDzd + 100 };
    await faculties.updateFacultyYear(adminId, facultyId, year.id, changed, original);
    const offered = await prisma.facultyYear.findFirst({ where: { id: year.id, isActive: true }, select: { priceDzd: true } });
    expect("new price saved and offered", offered?.priceDzd === original.priceDzd + 100);
    expect("price change audited", (await auditCount(adminId, "faculty_year", year.id)) === 1);

    // A form loaded before that change is refused
    expect(
      "stale form refused",
      await refusedWith(faculties.updateFacultyYear(adminId, facultyId, year.id, { ...original, priceDzd: 1 }, original), "entre-temps"),
    );

    // Hidden: no longer offered, subscribers keep access
    await faculties.setFacultyYearActive(adminId, facultyId, year.id, false);
    const offers = await prisma.facultyYear.findMany({ where: { facultyId, isActive: true }, select: { id: true } });
    expect("hidden year leaves the offers", !offers.some((o) => o.id === year.id));
    if (direct[0] && !row.level.unlocksAllYears) {
      const access = await getAccessibleFacultyYearIds(direct[0].userId, facultyId);
      expect("its subscriber keeps access", access.includes(year.id));
    }
  } finally {
    await prisma.facultyYear.update({ where: { id: year.id }, data: original });
  }
}

async function checkLevelOrder(adminId: string) {
  console.log("Levels (global)");
  const levels = await faculties.listLevelsAdmin();
  const before = levels.map((l) => l.id).join();
  await faculties.moveStudyYear(adminId, levels[0].id, "down");
  const moved = await faculties.listLevelsAdmin();
  expect("move down swaps the first two levels", moved[0].id === levels[1].id && moved[1].id === levels[0].id);
  await faculties.moveStudyYear(adminId, levels[0].id, "up");
  expect("move up restores the order", (await faculties.listLevelsAdmin()).map((l) => l.id).join() === before);
  expect("first level can't move up (no change)", (await faculties.moveStudyYear(adminId, levels[0].id, "up"), true));
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  // Straight from the database: `@/server/faculties` needs Next (notFound)
  const faculty = await prisma.faculty.findUnique({ where: { slug: "alger" }, select: { id: true } });
  if (!faculty) throw new Error("No Alger faculty: run `npm run seed:demo` first");
  const yearOrder = await prisma.studyYear.findMany({ select: { id: true, sortOrder: true } });
  try {
    await checkYears(admin.id, faculty.id);
    await checkLevelOrder(admin.id);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    // Put back the orders that changed and remove this run's audit rows
    // (one statement at a time: a long batch transaction times out on a slow network)
    const years = await prisma.studyYear.findMany({ select: { id: true, sortOrder: true } });
    for (const y of yearOrder) {
      if (years.find((n) => n.id === y.id)?.sortOrder !== y.sortOrder) {
        await prisma.studyYear.update({ where: { id: y.id }, data: { sortOrder: y.sortOrder } });
      }
    }
    await prisma.auditLog.deleteMany({
      where: { actorId: admin.id, entityType: { in: ["study_year", "faculty_year"] }, createdAt: { gte: startedAt } },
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
